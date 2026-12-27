// The fountain of the Olympic Museum on the Quai d'Ouchy (w19, report 108), with its walls, its name twice and the four flags. Node-safe.
// Four basins one above the other in the slope: over the red rim of the upper one the water runs down a wall of grooved white stone, the two
// middle ones have a row of spouts each, the lowest one jets. Lines and heights: laser survey 2025 (rims and water within 0.15 m), aerial photo;
// stone, colours, spouts, jets, the name: photos 2006 to 2023. Assumed: how the spouts spread (37 with the jets) and the steps behind the wall.
import { OF, off, path } from './olympic-plan.js';
import earcut from 'earcut';
import { hex, mul } from '../hero-lakeside/kit.js';
import { COURT, canalRing } from '../hero-lakeside/olympic-court.js';
import { GLYPHS, inscription } from '../hero-palud/geom.js';

const C = {
  stone: hex('#ece7da'), wet: hex('#ebe5d3'), cap: hex('#e4dfd2'), red: hex('#8c3b33'), grey: hex('#8f8c84'), pool: [0.44, 0.68, 0.63], canal: [0.35, 0.31, 0.23], slab: [0.05, 0.10, 0.11], spout: hex('#3a3632'), fall: [0.93, 0.97, 0.98], glass: hex('#c9cfc2'),
  mast: hex('#e6e8e8'), ink: hex('#4a4b4d'), blue: hex('#0a7fc2'), black: hex('#1d1d1b'), crimson: hex('#d9263a'), yellow: hex('#f0b01e'), green: hex('#12964a'), white: hex('#f4f4f1'), flagRed: hex('#c8102e'), flagGreen: hex('#0b8a43'),
};

/** Where the spouts sit: [{ x, y, z, nx, nz, water (below) }]. */
export function spouts() {
  return OF.spouts.flatMap(([n, y], i) => {
    const P = path(OF[i ? 'two' : 'one']).filter((p) => p.g === 1), a = P[0].s + 0.6, b = P.at(-1).s - 0.7;
    return Array.from({ length: n }, (_, j) => { const s = a + (b - a) * j / (n - 1), p = P.reduce((q, r) => (Math.abs(r.s - s) < Math.abs(q.s - s) ? r : q)); return { x: p.x + p.nx * 0.1, y, z: p.z + p.nz * 0.1, nx: p.nx, nz: p.nz, water: OF.water[i] }; });
  });
}

/** k: a kit of the shore layer; near: with spouts, foam, name and folds of the flags. */
export function buildOlympic(k, near = true) {
  const step = near ? 0.5 : 1.7, foam = near ? (k.jets ??= []) : [];
  // a band along a line between two offsets and heights, shaded round (n = [sideways, up])
  const band = (mat, P, [d0, y0], [d1, y1], col, n0, n1 = n0, g = null) => {
    const Y = (y, p) => (typeof y === 'function' ? y(p) : y), v = (p, d, y) => [off(p, d)[0], Y(y, p), off(p, d)[1]], N = (p, n) => [p.nx * n[0], n[1], p.nz * n[0]];
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1];
      if (a.g !== b.g || (g !== null && a.g !== g)) continue;
      const q = [v(a, d0, y0), v(b, d0, y0), v(b, d1, y1), v(a, d1, y1)], nn = [N(a, n0), N(b, n0), N(b, n1), N(a, n1)], flat = Math.abs(n0[1]) > 0.7, w = (p, d, y) => [p.s, flat ? d : y[1]], uv = [w(a, d0, q[0]), w(b, d0, q[1]), w(b, d1, q[2]), w(a, d1, q[3])];
      const hint = [nn[0][0] + nn[2][0], nn[0][1] + nn[2][1], nn[0][2] + nn[2][2]];
      k.tri(mat, q[0], q[1], q[2], col, hint, [nn[0], nn[1], nn[2]], [uv[0], uv[1], uv[2]]);
      k.tri(mat, q[0], q[2], q[3], col, hint, [nn[0], nn[2], nn[3]], [uv[0], uv[2], uv[3]]);
    }
  };
  const cap = (mat, P, y, a, b, h, col, g = null) => { // flat coping from offset a to b
    band(mat, P, [a, y], [b, y], col, [0, 1], [0, 1], g);
    band(mat, P, [b, y], [b, typeof y === 'function' ? (p) => y(p) - h : y - h], mul(col, 0.94), [1, 0], [1, 0], g);
    band(mat, P, [a, y], [a, typeof y === 'function' ? (p) => y(p) - h : y - h], mul(col, 0.94), [-1, 0], [-1, 0], g);
  };
  const fall = (P, y, to, g = null) => { // red rounded rim, the water over it and down the grooved wall
    const R = near ? [[-0.17, -0.12], [-0.13, -0.02], [0, 0.02], [0.12, -0.02], [0.19, -0.1], [0.17, -0.2], [0.05, -0.24]] : [[-0.17, -0.1], [0, 0.02], [0.18, -0.08], [0.07, -0.24]];
    const n = R.map(([d, h]) => { const x = d - 0.01, u = h + 0.12, l = Math.hypot(x, u) || 1; return [x / l, u / l]; });
    for (let i = 0; i + 1 < R.length; i++) band('paint', P, [R[i][0], y + R[i][1]], [R[i + 1][0], y + R[i + 1][1]], C.red, n[i], n[i + 1], g);
    band('curtain', P, [0.06, y - 0.2], [0.06, to - 0.1], C.wet, [1, 0], [1, 0], g);
    if (near) for (let i = 1; i < P.length; i += 2) if (g === null || P[i].g === g) { const [x, z] = off(P[i], 0.16); foam.push({ x, y: to, z, h: 0.1, w: 0.2 }); }
  };
  const pool = (ring, y, col = C.pool) => { const t = earcut(ring.flat()); for (let i = 0; i < t.length; i += 3) k.tri('water', ...[0, 1, 2].map((j) => [ring[t[i + j]][0], y, ring[t[i + j]][1]]), col, [0, 1, 0]); };
  const wall = (P, y, w = 0.3, g = null) => {
    const under = typeof y === 'function' ? (p) => y(p) - 0.07 : y - 0.07;
    band('flute', P, [0, under], [0, OF.foot], C.stone, [1, 0], [1, 0], g);
    band('stone', P, [-w, under], [-w, OF.foot + 1], C.cap, [-1, 0], [-1, 0], g);
    cap('stone', P, y, -w - 0.03, 0.04, 0.07, C.cap, g);
    for (const [p, s] of [[P[0], -1], [P.at(-1), 1]]) { const a = off(p, 0), b = off(p, -w), t = typeof y === 'function' ? y(p) : y; k.quad('stone', [a[0], t, a[1]], [b[0], t, b[1]], [b[0], OF.foot, b[1]], [a[0], OF.foot, a[1]], C.cap, [p.nz * s, 0, -p.nx * s]); }
  };
  const low = path(OF.low, step), one = path(OF.one, step), two = path(OF.two, step), top = path(OF.top, step), back = path(OF.back, near ? 1.05 : step), stp = path(OF.step, step), stepWall = path(OF.stepWall, step), W = OF.water, Y = OF.rim;
  const at = (P, d) => P.map((p) => off(p, d)), front = top.filter((p) => p.g === 2), rear = top.filter((p) => p.g === 0), name = path(OF.name, step), garden = path(OF.garden, step), east = path(OF.east, step);

  // the lowest basin: grooved outside, grey stone on top
  band('flute', low, [0.14, Y[0] - 0.1], [0.14, OF.foot], C.stone, [1, 0]);
  cap('stone', low, Y[0], -0.2, 0.2, 0.1, C.grey);
  band('stone', low, [-0.14, Y[0] - 0.1], [-0.14, W[0] - 0.3], C.cap, [-1, 0]);
  // (under the wall it goes on: one outline, the next basin and the step cut it off)
  pool([...at(low, -0.14), ...at(east, 0).filter((p) => p[1] > 765.3).reverse(), ...at(one, -0.2).reverse(), [-35.1, 755.8], ...at(garden, 0).reverse(), ...at(name, 0).filter((p) => p[0] > -43.8).reverse()], W[0]);
  // the two middle ones: white rims with spouts, the west end a small fall with a red rim
  for (const [P, i, x] of [[one, 1, -34.75], [two, 2, -32.4]]) {
    fall(P, Y[i], W[i - 1], 0);
    band('flute', P, [0.06, Y[i] - 0.1], [0.06, W[i - 1] - 0.15], C.stone, [1, 0], [1, 0], 1);
    cap('stone', P, Y[i], -0.14, 0.13, 0.1, C.cap, 1);
    pool([...at(P, -0.05), ...at(front.filter((p) => p.x > x), 0).reverse()], W[i]);
  }
  // the step behind the wall
  fall(stp, Y[2], W[0]);
  wall(stepWall, Y[3] + 0.02);
  pool([...at(stp, 0), ...at(rear.filter((p) => p.x > -35.1), 0).reverse(), ...at(stepWall, 0).reverse()], W[2]);
  // the upper one: the water comes over the red rim all round, dark slabs in the floor along the lawn
  fall(top, Y[3], W[0], 0); fall(top, Y[3], W[0], 1);
  fall(front.filter((p) => p.x < -34.6), Y[3], W[0]); fall(front.filter((p) => p.x > -35 && p.x < -32), Y[3], W[1]); fall(front.filter((p) => p.x > -32.7), Y[3], W[2]);
  cap('stone', back, 378, -0.16, 0.16, 0.12, C.cap);
  band('stone', back, [0.12, 377.9], [0.12, 376.6], C.cap, [1, 0]);
  pool([...at(top, -0.05), ...at(back, -1.0)], W[3]);
  band('water', back, [-0.12, W[3]], [-0.3, W[3]], C.pool, [0, 1]);
  for (let i = 0; i + 1 < back.length; i++) {
    const a = back[i], b = back[i + 1], s = (a.s + b.s) / 2, L = b.s - a.s, bars = a.x < -14.9 && a.x > -27.2 && a.z < 762, cut = [0, 0.16 / L, 1];
    for (let j = 0; j < 2; j++) {
      const p = (t, d) => { const q = off(a, d), r = off(b, d); return [q[0] + (r[0] - q[0]) * t, W[3], q[1] + (r[1] - q[1]) * t]; }, t0 = cut[j], t1 = Math.min(1, cut[j + 1]);
      k.quad('water', p(t0, -0.3), p(t1, -0.3), p(t1, -1), p(t0, -1), bars && j && s > 0 ? C.slab : C.pool, [0, 1, 0]);
    }
  }
  // the canal in the park above: shallow, its pale floor shows green through the water (aerial photo 2023); its stone is the museum's (hero-lakeside)
  pool(canalRing(0), COURT.canal.water, C.canal);
  // walls beside it
  wall(name, OF.nameTop); wall(garden, OF.nameTop);
  const E1 = east.at(-1).s; wall(east, (p) => OF.eastTop[0] + (OF.eastTop[1] - OF.eastTop[0]) * Math.min(1, p.s / E1 * 1.6));

  if (near) for (const s of spouts()) {
    k.strut('paint', [s.x - s.nx * 0.05, s.y, s.z - s.nz * 0.05], [s.x + s.nx * 0.2, s.y, s.z + s.nz * 0.2], 0.075, C.spout);
    const drop = s.y - s.water, reach = 0.42 + 0.16 * drop, m = 4, tx = s.nz, tz = -s.nx, P = Array.from({ length: m + 1 }, (_, i) => { const t = i / m; return [s.x + s.nx * (0.2 + reach * t), s.y - drop * t * t, s.z + s.nz * (0.2 + reach * t)]; });
    for (let i = 0; i < m; i++) for (let j = 0; j < 3; j++) {
      const c = (q, j2, i2) => { const w = 0.022 + 0.012 * i2 / m, a = j2 * 2.0944; return [q[0] + tx * w * Math.cos(a), q[1] + w * Math.sin(a), q[2] + tz * w * Math.cos(a)]; }, uv = (i2, j2) => [j2 * 0.05 + s.x, -i2 * 0.16], n = [tx * Math.cos((j + 0.5) * 2.0944), Math.sin((j + 0.5) * 2.0944), tz * Math.cos((j + 0.5) * 2.0944)];
      k.tri('curtain', c(P[i], j, i), c(P[i], j + 1, i), c(P[i + 1], j + 1, i + 1), C.fall, n, null, [uv(i, j), uv(i, j + 1), uv(i + 1, j + 1)]);
      k.tri('curtain', c(P[i], j, i), c(P[i + 1], j + 1, i + 1), c(P[i + 1], j, i + 1), C.fall, n, null, [uv(i, j), uv(i + 1, j + 1), uv(i + 1, j)]);
    }
    foam.push({ x: P[m][0], y: s.water, z: P[m][2], h: 0.12, w: 0.14 });
  }
  for (const [x, z] of OF.jets) (k.jets ??= []).push({ x, y: W[0], z, h: OF.jet, w: 0.42 });
  if (near) { const [x, z] = OF.tap, y = OF.foot + 0.3; k.lathe('paint', x, z, [[0.09, y], [0.07, y + 1], [0.001, y + 1.06]], 8, C.ink); k.strut('paint', [x, y + 0.9, z], [x + 0.16, y + 0.9, z + 0.1], 0.03, C.mast); }
  signs(k, near); flags(k, near);
  return k;
}

const frame = (a, b, y0) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return (u, y, c) => [a[0] + t[0] * u - t[1] * c, y0 + y, a[1] + t[1] * u + t[0] * c]; };
const RINGS = [[0, 0, 'blue'], [1.08, 0, 'black'], [2.16, 0, 'crimson'], [0.54, -0.5, 'yellow'], [1.62, -0.5, 'green']]; // in ring diameters
function rings(k, F, u, y, d, c, both = false) {
  const n = 14, r = d / 2, w = d * 0.085;
  for (const [x, v, col] of RINGS) for (let i = 0; i < n; i++) {
    const p = (j, q) => F(u + r + x * d + Math.cos(j / n * 6.2832) * q, y + v * d + Math.sin(j / n * 6.2832) * q, c), m = F(0, 0, 1), o = F(0, 0, 0), N = [m[0] - o[0], 0, m[2] - o[2]];
    k.quad('paint', p(i, r - w), p(i + 1, r - w), p(i + 1, r), p(i, r), C[col], N);
  }
}
/** Rings, three columns, LE / MUSÉE / OLYMPIQUE on a plate of glass: on the wall the water runs down, and on the low wall at the way in. */
function signs(k, near) {
  if (!near) return;
  const A = OF.top[2], B = OF.name[0];
  for (const [F, u, c, plate] of [[frame(A[0], A[3], 376.35), 0.35, 0.16, true], [frame(B[0], B[1], 375.75), 0.15, 0.03, false]]) {
    const m = F(0, 0, 1), o = F(0, 0, 0), N = [m[0] - o[0], 0, m[2] - o[2]], ink = { quad: (a, b, c2, d, col) => k.quad('paint', a, b, c2, d, col, N) };
    if (plate) k.quad('paint', F(u - 0.08, -0.08, c - 0.02), F(u + 2.2, -0.08, c - 0.02), F(u + 2.2, 0.86, c - 0.02), F(u - 0.08, 0.86, c - 0.02), C.glass, N);
    rings(k, F, u, 0.62, 0.25, c);
    for (let i = 0; i < 3; i++) k.quad('paint', F(u + 0.2 + i * 0.13, 0.02, c), F(u + 0.29 + i * 0.13, 0.02, c), F(u + 0.29 + i * 0.13, 0.3, c), F(u + 0.2 + i * 0.13, 0.3, c), C.ink, N);
    const wide = (t) => [...t].reduce((w, ch) => w + ({ I: 0.35, M: 1 }[ch] ?? 0.85) * 0.17, 0);
    for (const [t, y] of [['LE', 0.56], ['MUSEE', 0.3], ['OLYMPIQUE', 0.04]]) inscription(ink, F, t, u + 0.86 + wide(t) / 2, y, 0.17, c, C.ink);
    const e = u + 0.86 + wide('MUS') + 0.05; k.quad('paint', F(e, 0.49, c), F(e + 0.02, 0.485, c), F(e + 0.09, 0.525, c), F(e + 0.07, 0.54, c), C.ink, N);   // the accent
  }
}
export const letters = ['LE', 'MUSEE', 'OLYMPIQUE'].every((t) => [...t].every((c) => GLYPHS[c]));

/** Four white masts, 13 m: Switzerland, Vaud, Lausanne, the Olympic flag, hanging in folds. */
function flags(k, near) {
  for (const [x, z, id] of OF.flags) {
    k.lathe('paint', x, z, [[0.085, OF.foot], [0.05, OF.mast], [0.001, OF.mast + 0.05]], near ? 8 : 4, C.mast);
    const n = near ? 6 : 1, W = 1.25, H = 1.9, y1 = OF.mast - 0.15, P = (i, v) => { const t = i / n, a = 0.35; return [x + 0.07 + W * t * Math.cos(a) * (1 - 0.25 * v), y1 - H * v - 0.45 * t * (1 + 0.2 * v), z + W * t * Math.sin(a) + (near ? 0.11 * Math.sin(i * 2.1 + v * 1.5) * t ** 0.5 : 0)]; };
    const bands = { ch: [[0, 1, C.flagRed]], vd: [[0, 0.5, C.white], [0.5, 1, C.flagGreen]], lsne: [[0, 0.4, C.white], [0.4, 1, C.flagRed]], ioc: [[0, 1, C.white]] }[id];
    const both = (a, b, c, d, col) => { for (const s of [1, -1]) k.quad('paint', a, b, c, d, col, [-0.34 * s, 0, 0.94 * s]); };
    for (let i = 0; i < n; i++) for (const [v0, v1, col] of bands) both(P(i, v0), P(i + 1, v0), P(i + 1, v1), P(i, v1), col);
    if (!near) continue;
    for (const s of [1, -1]) {
      const Q = (t, v) => { const i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i, a = P(i, v), b = P(i + 1, v); return [a[0] + (b[0] - a[0]) * f - 0.34 * 0.02 * s, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f + 0.94 * 0.02 * s]; };
      const patch = (t0, t1, v0, v1, col) => { for (let i = Math.floor(t0 * n + 1e-6); i < t1 * n - 1e-6; i++) { const a = Math.max(t0, i / n), b = Math.min(t1, (i + 1) / n); k.quad('paint', Q(a, v0), Q(b, v0), Q(b, v1), Q(a, v1), col, [-0.34 * s, 0, 0.94 * s]); } };
      if (id === 'ch') { patch(0.2, 0.8, 0.42, 0.58, C.white); patch(0.4, 0.6, 0.3, 0.42, C.white); patch(0.4, 0.6, 0.58, 0.7, C.white); }
      if (id === 'ioc') for (const [a, v, col] of RINGS) for (let i = 0; i < 10; i++) { const p = (j, r) => Q(0.24 + a * 0.2 + r * Math.cos(j * 0.62832), 0.45 - v * 0.13 + r * 0.66 * Math.sin(j * 0.62832)); k.quad('paint', p(i, 0.08), p(i + 1, 0.08), p(i + 1, 0.1), p(i, 0.1), C[col], [-0.34 * s, 0, 0.94 * s]); }
    }
  }
}

/** Two textures, one tile TILE m wide: grooves in white stone; the same with water running down (the layer moves it). { size, map (RGBA sRGB), normal (RGBA) } */
export const TILE = 1.12;
export const RUN = 1.5;            // m/s down the wall
export function grooveTexture(wet, size = 256) {
  const N = 14, h = new Float32Array(size * size), map = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4), hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y, w, t) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), H = (a, b) => hash((a % w + w) % w, (b % t + t) % t + 57 * w); return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v; };
  const streak = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, wob = wet ? 0 : (noise(u * N, v * 18, N, 18) - 0.5) * 0.45, r = Math.abs(Math.sin(Math.PI * (u * N + wob)));
    const chip = wet ? 0 : noise(u * 40, v * 40, 40, 40) * 0.25;
    streak[y * size + x] = wet ? Math.max(0, noise(u * 56, v * 5, 56, 5) * 0.6 + noise(u * 28, v * 14, 28, 14) * 0.55 - 0.38) * 2.1 : 0;
    h[y * size + x] = r ** 0.7 * (1 - chip) + (wet ? 0.35 * noise(u * 40, v * 9, 40, 9) : 0);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, a = h[i], s = Math.min(1, streak[i]), l = (wet ? 0.60 + 0.24 * a : 0.55 + 0.42 * Math.min(1, a)) * (1 - s) + s, q = 4 * i;
    map[q] = 255 * Math.min(1, l); map[q + 1] = 255 * Math.min(1, l * (wet ? 1.0 : 0.995)); map[q + 2] = 255 * Math.min(1, l * (wet ? 0.985 : 0.985)); map[q + 3] = 255;
    const k = wet ? 1.6 : 2.6, dx = (h[y * size + (x + 1) % size] - h[y * size + (x + size - 1) % size]) * k, dy = (h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x]) * k, m = Math.hypot(dx, dy, 1);
    normal[q] = 127.5 - 127.5 * dx / m; normal[q + 1] = 127.5 - 127.5 * dy / m; normal[q + 2] = 127.5 + 127.5 / m; normal[q + 3] = 255;
  }
  return { size, map, normal };
}
