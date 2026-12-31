// Carving of the great hall (w29): a height picture and the shapes that carry it: flowers, garlands, scrolls, leaves, folds of cloth. The model gives the large shape, the picture the chisel work on it (stone of style 5
// in materials.js: grey = height, 0.5 = the plain surface). One canvas of 1024 × 768, drawn when the near model is built. All our own drawing. Node-safe but for carvings(), which needs a browser.
import { polyDir } from './facade.js';

/** [x0, y0, x1, y1] in pixels from the top left. */
export const ORN = {
  vase: [0, 0, 288, 480], swag: [288, 0, 524, 480], basket: [528, 0, 1024, 310], pendant: [528, 318, 592, 510], egg: [600, 318, 696, 414], buds2: [704, 318, 800, 510], buds3: [800, 318, 896, 510], wreath: [600, 420, 696, 510], leaves: [904, 318, 1020, 404], buds: [904, 412, 1020, 510], flutes: [0, 484, 524, 510], folds: [0, 512, 512, 768],
};
const W = 1024, H = 768;
/** Point of a region: x from 0 (left) to 1, y from 0 (foot) to 1. */
export const ornAt = (key, x, y) => { const [a, t, b, f] = ORN[key]; return [(a + (b - a) * x) / W, 1 - (f - (f - t) * y) / H]; };
/** Picture of a region on [s0, s1] × [y0, y1] of a face. */
export const ornUV = (key, s0, s1, y0, y1) => (s, y) => ornAt(key, Math.min(1, Math.max(0, (s - s0) / (s1 - s0))), Math.min(1, Math.max(0, (y - y0) / (y1 - y0))));

const turn = (F) => Math.sign(F.t[0] * F.n[1] - F.t[1] * F.n[0]) || 1, side = (F, x, y, z) => [F.t[0] * x + F.N[0] * z, y, F.t[1] * x + F.N[2] * z];

/** Raised work on a wall, over a grid of m × n cells: field(s, y) = [distance to its outline, negative inside; how far it stands out]. Corners beside the outline are pulled onto it: its edge runs
 *  smoothly however wide the cells are. uv(s, y): place in the picture; soft: 0 … 0.5 takes all relief out of it. */
export function carve({ B }, F, [s0, s1, y0, y1], m, n, field, { d = 0, col, uv = null, deep = 10, soft = 0 }) {
  const W = m + 1, N = W * (n + 1), ds = (s1 - s0) / m, dy = (y1 - y0) / n, S = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), I = new Uint8Array(N), G = new Float32Array(3 * N), T = [], up = turn(F);
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= m; i++, k++) { S[k] = s0 + i * ds; Y[k] = y0 + j * dy; const [f, z] = field(S[k], Y[k]); if (f < 0 && i && j && i < m && j < n) { I[k] = 1; Z[k] = z; } }
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * W + i, b = a + 1, c = b + W, e = a + W; if (I[a] || I[b] || I[c] || I[e]) T.push(...(Math.abs(Z[a] - Z[c]) < Math.abs(Z[b] - Z[e]) ? [a, b, c, a, c, e] : [a, b, e, b, c, e])); }
  const used = new Set(T), reach = 0.8 * Math.hypot(ds, dy), e = 0.2 * Math.min(ds, dy), ri = Math.max(1, Math.round(0.09 / ds)), rj = Math.max(1, Math.round(0.09 / dy)), H = (i, j) => (i < 0 || j < 0 || i > m || j > n ? 0 : Z[j * W + i]);
  for (const k of used) if (!I[k]) { const [x, y] = [S[k], Y[k]], f = Math.min(reach, Math.max(0, field(x, y)[0])), gx = field(x + e, y)[0] - field(x - e, y)[0], gy = field(x, y + e)[0] - field(x, y - e)[0], l = Math.hypot(gx, gy) || 1; S[k] = Math.min(s1, Math.max(s0, x - (f * gx) / l)); Y[k] = Math.min(y1, Math.max(y0, y - (f * gy) / l)); }
  for (let q = 0; q < T.length; q += 3) { const a = T[q]; let [b, c] = [T[q + 1], T[q + 2]]; if ((S[b] - S[a]) * (Y[c] - Y[a]) < (Y[b] - Y[a]) * (S[c] - S[a])) [T[q + 1], T[q + 2]] = [b, c] = [c, b]; const [px, py, pz] = [S[b] - S[a], Y[b] - Y[a], Z[b] - Z[a]], [qx, qy, qz] = [S[c] - S[a], Y[c] - Y[a], Z[c] - Z[a]], g = [py * qz - pz * qy, pz * qx - px * qz, px * qy - py * qx]; for (const k of [a, b, c]) for (let i = 0; i < 3; i++) G[3 * k + i] += g[i]; }
  B.use('stone'); B.jt = uv ? 5 + soft : 0; const P = B.p, at = new Int32Array(N); P.grow(used.size, T.length);
  for (const k of used) {
    G[3 * k + 2] = Math.max(G[3 * k + 2], 0.25 * Math.hypot(G[3 * k], G[3 * k + 1]) + 1e-9);                              // (triangles pulled flat at the outline say nothing about the light)
    const i = k % W, j = (k - i) / W, l = Math.hypot(G[3 * k], G[3 * k + 1], G[3 * k + 2]); let low = -Z[k]; for (const [a, b] of [[ri, 0], [-ri, 0], [0, rj], [0, -rj], [ri, rj], [-ri, -rj], [ri, -rj], [-ri, rj]]) low += H(i + a, j + b) / 8; const q = low > 0 ? 1 - Math.min(0.5, low * deep) : 1 + Math.min(0.08, -low * 2);
    at[k] = P.n; B.v(F.P(S[k], Y[k], d + 0.003 + Z[k]), side(F, G[3 * k] / l, G[3 * k + 1] / l, G[3 * k + 2] / l), [col[0] * q, col[1] * q, col[2] * q], uv ? uv(S[k], Y[k]) : [S[k], Y[k]]);
  }
  for (let q = 0; q < T.length; q += 3) for (const k of up > 0 ? [0, 1, 2] : [0, 2, 1]) P.idx[P.ni++] = at[T[q + k]]; B.jt = 0;
}
/** Outline and height of eggs [middle, half width, half height, how far they stand out], for carve(). */
export const eggs = (L) => (s, y) => { let f = 9, z = 0; for (const [cx, cy, rx, ry, h] of L) { const q = Math.hypot((s - cx) / rx, (y - cy) / ry); f = Math.min(f, (q - 1) * Math.min(rx, ry)); if (q < 1) z = Math.max(z, h * (0.25 + 0.75 * Math.sqrt(1 - q * q))); } return [f, z]; };

/** Rods of cloth and stone melted into one another (a wrapped figure): rods = [[x, y, z, half thickness], [the same at its other end]], x along the wall, y up, z before it; box = [x0, x1, y0, y1, z0, z1];
 *  soft = how far they flow together. Surface nets over cells of `cell` metres. → { P, N, K (how open each point lies, 0 … 1), T (triangles, seen from outside) } */
export function melt(rods, [x0, x1, y0, y1, z0, z1], cell, soft) {
  const nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1, S = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i, far = 0.24, span = (a, b, r, o, n) => [Math.max(0, Math.ceil((Math.min(a, b) - r - far - o) / cell)), Math.min(n - 1, Math.floor((Math.max(a, b) + r + far - o) / cell))];
  for (const [a, b] of rods) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = 1 / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), r = Math.max(a[3], b[3]), [i0, i1] = span(a[0], b[0], r, x0, nx), [j0, j1] = span(a[1], b[1], r, y0, ny), [k0, k1] = span(a[2], b[2], r, z0, nz);
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + i * cell - a[0], y = y0 + j * cell - a[1], z = z0 + k * cell - a[2], t = Math.min(1, Math.max(0, (x * d[0] + y * d[1] + z * d[2]) * l)), g = Math.sqrt((x - t * d[0]) ** 2 + (y - t * d[1]) ** 2 + (z - t * d[2]) ** 2) - a[3] - (b[3] - a[3]) * t; if (g < far) S[at(i, j, k)] += Math.exp(-g / soft); }
  }
  for (let q = 0; q < S.length; q++) S[q] = S[q] > 0 ? Math.min(far, -Math.log(S[q]) * soft) : far;
  const id = new Int32Array(S.length).fill(-1), P = [], N = [], K = [], T = [], val = (x, y, z) => S[at(Math.min(nx - 1, Math.max(0, Math.round((x - x0) / cell))), Math.min(ny - 1, Math.max(0, Math.round((y - y0) / cell))), Math.min(nz - 1, Math.max(0, Math.round((z - z0) / cell))))], C = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => [q & 1, (q >> 1) & 1, q >> 2]), E = C.flatMap((a, i) => C.flatMap((b, j) => (j > i && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) === 1 ? [[i, j]] : []))), v = new Float32Array(8);
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { v[q] = S[at(i + C[q][0], j + C[q][1], k + C[q][2])]; if (v[q] < 0) m++; } if (!m || m === 8) continue; const p = [0, 0, 0]; let n = 0;
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); for (let q = 0; q < 3; q++) p[q] += C[a][q] + (C[b][q] - C[a][q]) * t; n++; }
    const w = [x0 + (i + p[0] / n) * cell, y0 + (j + p[1] / n) * cell, z0 + (k + p[2] / n) * cell], g = [0, 0, 0]; for (let q = 0; q < 8; q++) for (let e = 0; e < 3; e++) g[e] += (C[q][e] ? 1 : -1) * v[q]; const l = Math.hypot(...g) || 1; id[at(i, j, k)] = P.length; P.push(w); N.push(g.map((x) => x / l));
    const o = (h) => Math.min(1, Math.max(0, val(w[0] + (g[0] / l) * h, w[1] + (g[1] / l) * h, w[2] + (g[2] / l) * h) / h)); K.push(0.5 * o(0.09) + 0.5 * o(0.19));
  }
  const quad = (a, b, c, d, inside) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; T.push(...(inside ? [a, b, c, a, c, d] : [a, c, b, a, d, c])); };
  for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) {
    const s = S[at(i, j, k)] < 0; if (s !== S[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s); if (s !== S[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], s); if (s !== S[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s);
  }
  const F = []; for (let q = 0; q < T.length; q += 3) { const t = [T[q], T[q + 1], T[q + 2]]; if (t.some((k) => P[k][2] > 0) && t.some((k) => N[k][2] > -0.3)) F.push(...t); } const old = [...new Set(F)], to = new Map(old.map((k, i) => [k, i]));      // (nobody sees what lies in the wall or looks at it)
  return { P: old.map((k) => P[k]), N: old.map((k) => N[k]), K: old.map((k) => K[k]), T: F.map((k) => to.get(k)) };
}
/** Sets such a shape before a wall at s = c, turned round for s = -1; uv(p): place in the picture of carvings; shade(p): 0 … 1. */
export function setShape({ B }, F, { P, N, K, T }, c, s, d, col, uv, shade = () => 1) {
  B.use('stone'); B.jt = 5; const Q = B.p, base = Q.n, same = (turn(F) > 0) === (s > 0); Q.grow(P.length, T.length);
  P.forEach((p, k) => { const o = (0.45 + 0.6 * K[k]) * shade(p); B.v(F.P(c + s * p[0], p[1], d + p[2]), side(F, s * N[k][0], N[k][1], N[k][2]), [col[0] * o, col[1] * o, col[2] * o], uv(p)); }); for (let q = 0; q < T.length; q += 3) for (const k of same ? [0, 1, 2] : [0, 2, 1]) Q.idx[Q.ni++] = base + T[q + k]; B.jt = 0;
}

/** Half-round body on a wall about the line s = c: rows [half width, how far it stands out, height] from below. */
export function body({ B }, F, c, rows, { seg = 12, d = 0, col, uv = null }) {
  B.use('stone'); B.jt = uv ? 5 : 0; const P = B.p, m = seg, n = rows.length - 1, up = turn(F); P.grow((m + 1) * (n + 1), m * n * 6); const base = P.n;
  rows.forEach(([w, q, y], j) => {
    const a = rows[Math.max(0, j - 1)], b = rows[Math.min(n, j + 1)], h = b[2] - a[2] || 1e-3, dw = (b[0] - a[0]) / h, dq = (b[1] - a[1]) / h, over = Math.max(0, (b[1] + a[1]) / 2 - q);
    for (let i = 0; i <= m; i++) { const t = Math.PI * (1 - i / m), x = Math.cos(t), z = Math.sin(t), N = [x / w, -((dw * x * x) / w + (dq * z * z) / q), z / q], l = Math.hypot(...N), k = (0.62 + 0.38 * Math.min(1, z * 2.2)) * (1 - Math.min(0.35, over * 6)), s = c + w * x; B.v(F.P(s, y, d + q * z), side(F, N[0] / l, N[1] / l, N[2] / l), [col[0] * k, col[1] * k, col[2] * k], uv ? uv(s, y) : [s, y]); }
  });
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = base + j * (m + 1) + i, b = a + 1, e = b + m + 1, f = a + m + 1; for (const x of up > 0 ? [a, b, e, a, e, f] : [a, e, b, a, f, e]) P.idx[P.ni++] = x; }
  B.jt = 0;
}
/** Half-round bar that hangs on a wall from y1 to y0; its picture comes again every `rep` metres. */
export function hung(ctx, F, c, w, y0, y1, out, { key = 'pendant', rep = 0.8, d = 0, col, tip = false }) {
  for (let y = y1; y > y0 + 0.02;) { const e = Math.max(y0, y - rep), top = y, last = tip && e === y0; body(ctx, F, c, last ? [[w * 0.35, out * 0.4, e], [w * 0.95, out * 0.95, e + Math.min(0.12, (y - e) * 0.6)], [w, out, y]] : [[w, out, e], [w, out, y]], { seg: 4, d, col, uv: (s, h) => ornAt(key, (s - c + w) / (2 * w), 1 - (top - h) / rep) }); y = e; }
}
/** Flat band with a picture that comes again every `unit` metres (part = share of the picture's width that is used); d = [below, above]; key may be a list: its pictures in turn. */
export function band({ B }, F, s0, s1, y0, y1, d, key, unit, col, part = 1) {
  const n = Math.max(1, Math.round((s1 - s0) / unit)), w = (s1 - s0) / n; B.use('stone'); B.jt = 5; for (let k = 0; k < n; k++) { const [a, b] = [s0 + k * w, s0 + (k + 1) * w]; const q = Array.isArray(key) ? key[k % key.length] : key; polyDir(B, [F.P(a, y0, d[0]), F.P(b, y0, d[0]), F.P(b, y1, d[1]), F.P(a, y1, d[1])], col, side(F, 0, d[0] - d[1], y1 - y0), [ornAt(q, 0, 0), ornAt(q, part, 0), ornAt(q, part, 1), ornAt(q, 0, 1)]); } B.jt = 0;
}
/** One open flower on a wall (the upper one of the picture 'pendant'). */
export const rosette = (ctx, F, s, y, r, out, { d = 0, col }) => carve(ctx, F, [s - r * 1.25, s + r * 1.25, y - r * 1.25, y + r * 1.25], 6, 6, eggs([[s, y, r, r, out]]), { d, col, deep: 6, soft: 0.28, uv: (a, b) => ornAt('pendant', 0.5 + (0.42 * (a - s)) / r, 0.82 + (0.14 * (b - y)) / r) });

export function carvings() {
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H }), c = cv.getContext('2d'); let seed = 1916; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), g8 = (h) => { const q = Math.round(255 * Math.min(1, Math.max(0, h))); return `rgb(${q},${q},${q})`; };
  c.fillStyle = g8(0.5); c.fillRect(0, 0, W, H);
  const on = (key, draw) => { const [a, t, b, f] = ORN[key]; c.save(); c.beginPath(); c.rect(a, t, b - a, f - t); c.clip(); c.translate(a, t); draw(b - a, f - t); c.restore(); };
  // half of an egg from height h0 at its rim to h1; what lies higher stays
  const dome = (x, y, rx, ry, h0, h1, rot = 0) => { c.save(); c.globalCompositeOperation = 'lighten'; c.translate(x, y); c.rotate(rot); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); for (const [q, k] of [[0, 1], [0.35, 0.94], [0.6, 0.8], [0.8, 0.6], [0.92, 0.39], [1, 0]]) g.addColorStop(q, g8(h0 + (h1 - h0) * k)); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); };
  // cut into the stone: a dark patch or line
  const pit = (x, y, rx, ry, h, rot = 0) => { c.save(); c.globalCompositeOperation = 'darken'; c.translate(x, y); c.rotate(rot); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, g8(h)); g.addColorStop(0.7, g8(h)); g.addColorStop(1, g8(1)); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); };
  const cut = (h, w, path) => { c.save(); c.globalCompositeOperation = 'darken'; c.strokeStyle = g8(h); c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); path(c); c.stroke(); c.restore(); };
  const bead = (h, w, path) => { c.save(); c.globalCompositeOperation = 'lighten'; c.lineCap = 'round'; for (const [q, k] of [[1, 0.35], [0.66, 0.75], [0.33, 1]]) { c.strokeStyle = g8(0.5 + (h - 0.5) * k); c.lineWidth = w * q; c.beginPath(); path(c); c.stroke(); } c.restore(); };
  const rose = (x, y, r, h = 0.95, n = 5) => { const a0 = rnd() * 7; pit(x, y, r * 1.12, r * 1.12, 0.3); for (const [m, q, z, b] of [[n + 2, 0.66, 0.36, 0.8], [n, 0.34, 0.3, 0.9]]) for (let k = 0; k < m; k++) { const a = a0 + (2 * Math.PI * (k + q)) / m; dome(x + r * q * Math.cos(a), y + r * q * Math.sin(a), r * z, r * z * 0.8, 0.38, h * b, a); } dome(x, y, r * 0.16, r * 0.16, 0.55, h); };
  const leaf = (x, y, l, w, rot, h = 0.85) => { dome(x + (l / 2) * Math.cos(rot), y + (l / 2) * Math.sin(rot), l / 2, w / 2, 0.32, h, rot); cut(0.42, Math.max(1, w * 0.1), (g) => { g.moveTo(x + l * 0.08 * Math.cos(rot), y + l * 0.08 * Math.sin(rot)); g.lineTo(x + l * 0.8 * Math.cos(rot), y + l * 0.8 * Math.sin(rot)); }); };
  const spiral = (x, y, r, dir = 1, from = 0) => { pit(x, y, r * 1.06, r * 1.06, 0.28); dome(x, y, r, r, 0.42, 0.9); cut(0.3, r * 0.13, (g) => { for (let k = 0; k <= 46; k++) { const t = k / 46, a = from + dir * t * 4.4 * Math.PI, q = r * (0.93 - 0.78 * t); g[k ? 'lineTo' : 'moveTo'](x + q * Math.cos(a), y + q * Math.sin(a)); } }); dome(x, y, r * 0.16, r * 0.16, 0.5, 1); };
  // hanging garland: small flowers and buds inside a crescent
  const swag = (x0, x1, y, sag, thick) => { const m = 15; for (let k = 0; k <= m; k++) { const t = k / m, x = x0 + (x1 - x0) * t, q = Math.sin(Math.PI * t), yc = y + sag * q, w = thick * (0.45 + 0.55 * q); pit(x, yc, w * 0.62, w * 0.62, 0.25); } for (let k = 0; k <= m; k++) { const t = k / m, x = x0 + (x1 - x0) * t, q = Math.sin(Math.PI * t), yc = y + sag * q, w = thick * (0.45 + 0.55 * q); if (k % 3 === 1) rose(x, yc, w * 0.4, 0.98); else for (let j = 0; j < 8; j++) dome(x + (rnd() - 0.5) * w * 0.7, yc + (rnd() - 0.5) * w * 0.95, w * 0.17, w * 0.15, 0.35, 0.75 + rnd() * 0.22); } };

  on('vase', (w, h) => {                                                        // from the foot: a crown of curled leaves, three bowls with a cord, a fringe and a heap of flowers
    const Y = (t) => h * (1 - t); for (let k = 0; k < 7; k++) { const x = w * (0.06 + (0.88 * k) / 6), s = k < 3 ? -1 : 1; pit(x, Y(0.085), w * 0.085, h * 0.08, 0.2); dome(x, Y(0.08), w * 0.075, h * 0.078, 0.35, 0.9); for (const q of [0.55, 0.2]) cut(0.45, 3, (g) => g.ellipse(x + s * w * 0.02, Y(0.05), w * 0.06 * q + 3, h * 0.06 * q + 6, 0, 0, 7)); dome(x + s * w * 0.03, Y(0.03), w * 0.03, w * 0.03, 0.5, 1); }
    for (const [b0, b1, f1, n] of [[0.17, 0.25, 0.44, 7], [0.45, 0.555, 0.72, 7], [0.73, 0.815, 0.985, 6]]) {
      for (let k = 0; k < 30; k++) dome((w * (k + 0.5)) / 30, Y(b0 + 0.018), w * 0.014, w * 0.014, 0.4, 0.9); cut(0.36, 3, (g) => { g.moveTo(0, Y(b0 + 0.036)); g.lineTo(w, Y(b0 + 0.036)); }); for (let k = 0; k < 40; k++) cut(0.44, 2, (g) => { g.moveTo((w * k) / 40, Y(b0 + 0.045)); g.lineTo((w * k) / 40, Y(b1 - 0.025)); });
      cut(0.22, 9, (g) => { g.moveTo(0, Y(b1)); g.lineTo(w, Y(b1)); }); for (let k = 0; k < 11; k++) { const x = (w * (k + 0.5)) / 11; for (const [dx, dy, r] of [[-4, -4, 4], [4, -4, 4], [0, 4, 5], [0, 11, 3]]) dome(x + dx, Y(b1 - 0.005) + dy, r, r, 0.45, 0.95); }
      const rows = 3; c.save(); c.beginPath(); c.rect(0, Y(f1), w, Y(b1) - Y(f1)); c.clip(); c.fillStyle = g8(0.34); c.fillRect(0, Y(f1), w, Y(b1) - Y(f1)); for (let j = 0; j < rows; j++) for (let k = -1; k <= n; k++) rose((w * (k + (j % 2 ? 1 : 0.5))) / n + (rnd() - 0.5) * 5, Y(b1 + ((f1 - b1) * (j + 0.42)) / rows) + (rnd() - 0.5) * 4, w * (0.074 - 0.006 * j), 0.98, j === 1 ? 6 : 5); c.restore(); for (const x of [0.02, 0.98]) for (let k = 0; k < 6; k++) dome(w * x, Y(b1 - 0.03 + k * 0.02), w * 0.03, w * 0.03, 0.4, 0.95);
    }
  });
  on('swag', (w, h) => { [0.7, 0.42, 0.13].forEach((t, k) => { const y = h * (1 - t), r = w * 0.135; bead(0.82, 13, (g) => { g.moveTo(r * 2.1, y - r * 0.6); g.quadraticCurveTo(w * 0.32, y - r * 0.2, w * 0.36, y + r * 0.7); g.moveTo(w - r * 2.1, y - r * 0.6); g.quadraticCurveTo(w * 0.68, y - r * 0.2, w * 0.64, y + r * 0.7); }); spiral(r * 1.12, y, r, 1, 2.6); spiral(w - r * 1.12, y, r, -1, 0.5); swag(w * 0.25, w * 0.75, y + r * 0.3, h * (k ? 0.085 : 0.095), h * 0.1); }); });
  on('basket', (w, h) => {                                                      // over the doors to the platform: a cushion of roses on two scrolled legs, leaves hanging under it, flowers at its feet (2.7 × 1.2 m)
    const X = (m) => w * (0.5 + m / 2.7), Y = (m) => h * (1 - m / 1.2), S = w / 2.7, V = h / 1.2; pit(X(0), Y(0.86), 0.86 * S, 0.42 * V, 0.36);
    for (const s of [-1, 1]) { spiral(X(s * 0.8), Y(0.42), 0.1 * S, s, s > 0 ? 3.2 : 0); bead(0.86, 0.12 * S, (g) => { g.moveTo(X(s * 0.82), Y(0.5)); g.bezierCurveTo(X(s * 0.98), Y(0.36), X(s * 0.86), Y(0.2), X(s * 0.76), Y(0.1)); }); spiral(X(s * 0.73), Y(0.11), 0.075 * S, -s, s > 0 ? 0 : 3.2); for (let k = 0; k < 6; k++) cut(0.44, 2.5, (g) => { g.moveTo(X(s * (0.84 + 0.05 * Math.sin(k))), Y(0.46 - 0.05 * k)); g.lineTo(X(s * (0.96 - 0.02 * k)), Y(0.44 - 0.055 * k)); });
      for (let k = 0; k < 15; k++) { const t = k / 14, q = Math.sin(Math.PI * t); leaf(X(s * (0.7 - 0.45 * t)), Y(0.44 - 0.2 * q), 0.17 * S, 0.12 * S * (0.6 + 0.5 * q), s > 0 ? 2.2 - 1.3 * t : 0.9 + 1.3 * t, 0.86); } for (let k = 0; k < 4; k++) rose(X(s * (0.98 + 0.11 * k)), Y(0.13 + 0.05 * Math.sin(k * 2.2)), 0.062 * S, 0.95, 6); for (let k = 0; k < 5; k++) dome(X(s * (0.95 + 0.09 * k)), Y(0.25 - 0.02 * k), 0.035 * S, 0.035 * S, 0.4, 0.85); }
    c.fillStyle = g8(0.62); c.fillRect(X(-0.7), Y(0.7), 1.4 * S, 0.16 * V); for (let k = 0; k < 40; k++) cut(0.42, 2, (g) => { g.moveTo(X(-0.69 + 0.0354 * k), Y(0.68)); g.lineTo(X(-0.69 + 0.0354 * k), Y(0.57)); }); cut(0.2, 4, (g) => { g.moveTo(X(-0.74), Y(0.54)); g.lineTo(X(0.74), Y(0.54)); }); bead(0.95, 7, (g) => { g.moveTo(X(-0.74), Y(0.7)); g.lineTo(X(0.74), Y(0.7)); }); for (const m of [-0.075, 0.075]) { c.fillStyle = g8(0.75); c.fillRect(X(m - 0.06), Y(0.53), 0.12 * S, 0.13 * V); }
    for (let j = 0; j < 4; j++) for (let k = 0; k <= 12 - j; k++) { const a = Math.PI * (0.03 + (0.94 * k) / (12 - j)), q = 1 - 0.17 * j; dome(X(0.79 * q * Math.cos(a)), Y(0.76 + 0.38 * q * Math.sin(a)), 0.09 * S, 0.075 * V, 0.36, 0.92 - 0.06 * j); cut(0.4, 2, (g) => g.ellipse(X(0.79 * q * Math.cos(a)), Y(0.76 + 0.38 * q * Math.sin(a)), 0.05 * S, 0.042 * V, 0, 0, 7)); }
    for (let k = 0; k < 7; k++) { const x = X(-0.57 + 0.19 * k), y = Y(0.82); pit(x, y, 0.1 * S, 0.1 * V, 0.3); dome(x, y, 0.09 * S, 0.092 * V, 0.42, 1); for (const q of [0.062, 0.034]) cut(0.5, 2.2, (g) => g.ellipse(x, y, q * S, q * V, 0, 0, 7)); dome(x, y, 0.018 * S, 0.018 * V, 0.6, 1); }
  });
  on('pendant', (w, h) => {                                                     // a round flower, then leaves that curl to both sides over a bunch of buds
    c.fillStyle = g8(0.2); c.fillRect(0, 0, w, h); [0.17, 0.67].forEach((t, q) => { for (const s of [-1, 1]) for (const [dy, l, a] of [[0.34, 0.5, 1.1], [0.27, 0.56, 0.75], [0.2, 0.54, 0.35]]) leaf(w / 2 + s * 3, h * (t + dy), w * l, w * 0.3, s > 0 ? a : Math.PI - a, 0.8); for (let k = 0; k < 9; k++) dome(w * (0.5 + 0.17 * Math.sin(k * 2.4)), h * (t + 0.24 + 0.017 * k), w * 0.075, w * 0.075, 0.45, 0.9);
      const y = h * t; pit(w / 2, y, w * 0.47, w * 0.47, 0.16); for (const [n, r, z, b] of [[9, 0.33, 0.13, 0.78], [6, 0.17, 0.12, 0.92]]) for (let k = 0; k < n; k++) { const a = (2 * Math.PI * (k + 0.5 * q)) / n; dome(w / 2 + w * r * Math.cos(a), y + w * r * Math.sin(a), w * z, w * z * 0.82, 0.38, b, a); } dome(w / 2, y, w * 0.08, w * 0.08, 0.6, 1); }); });
  on('egg', (w, h) => {                                                         // one piece of the moulding round the arch: a round shield between two curled leaves
    c.fillStyle = g8(0.3); c.fillRect(0, 0, w, h); for (const s of [-1, 1]) { dome(w / 2 + s * w * 0.42, h * 0.5, w * 0.13, h * 0.42, 0.34, 0.78); cut(0.4, 3, (g) => { g.moveTo(w / 2 + s * w * 0.42, h * 0.14); g.lineTo(w / 2 + s * w * 0.42, h * 0.86); }); for (const y of [0.12, 0.88]) dome(w / 2 + s * w * 0.3, h * y, w * 0.09, h * 0.08, 0.4, 0.9); }
    pit(w / 2, h * 0.5, w * 0.33, h * 0.42, 0.22); dome(w / 2, h * 0.52, w * 0.28, h * 0.36, 0.4, 1); cut(0.55, 3, (g) => g.ellipse(w / 2, h * 0.52, w * 0.19, h * 0.25, 0, 0, 7)); dome(w / 2, h * 0.14, w * 0.1, h * 0.08, 0.45, 0.95); });
  for (const n of [2, 3]) on('buds' + n, (w, h) => {                            // one unit of the friezes: a shallow flute, two grooves beside it, two or three flowers on a stem at its foot, a scalloped edge on top (0.3 × 1.05 m)
    for (const x of [0.2, 0.29]) cut(0.26, 4, (g) => { g.moveTo(w * x, h); g.lineTo(w * x, h * 0.03); }); cut(0.24, 5, (g) => { g.moveTo(0, h * 0.035); g.quadraticCurveTo(w * 0.12, h * 0.045, w * 0.25, h * 0.03); g.quadraticCurveTo(w * 0.62, h * 0.005, w, h * 0.035); });
    for (let k = 0; k < n; k++) { const y = h * (0.9 - 0.14 * k); pit(w * 0.62, y, w * 0.21, h * 0.07, 0.2); for (const s of [-1, 0, 1]) leaf(w * 0.62, y + h * 0.045, h * 0.065, w * 0.1, -Math.PI / 2 + s * 0.5, 0.8); for (const [dx, dy] of [[-0.11, -0.022], [0.11, -0.022], [0, -0.04], [-0.05, -0.008], [0.06, -0.01]]) dome(w * (0.62 + dx), y + h * dy, w * 0.085, h * 0.022, 0.4, 0.95); } });
  on('wreath', (w, h) => { c.fillStyle = g8(0.4); c.fillRect(0, 0, w, h); for (let k = -1; k < 5; k++) for (const s of [-1, 1]) leaf((w * k) / 4, h / 2, w * 0.42, h * 0.4, s * 0.42, 0.9); for (let k = 0; k < 4; k++) dome((w * (k + 0.55)) / 4, h / 2, 6, 6, 0.5, 1); });
  on('leaves', (w, h) => { c.fillStyle = g8(0.4); c.fillRect(0, 0, w, h); for (let k = 0; k < 5; k++) { const x = (w * (k + 0.5)) / 5; dome(x, h * 1.02, w * 0.088, h * 0.94, 0.42, 0.88); cut(0.36, 3, (g) => g.ellipse(x, h * 1.02, w * 0.056, h * 0.7, 0, 0, 7)); dome(x, h * 0.72, w * 0.03, h * 0.24, 0.5, 1); dome(x + w * 0.1, h * 0.3, w * 0.02, h * 0.2, 0.42, 0.8); } });
  on('buds', (w, h) => { c.fillStyle = g8(0.3); c.fillRect(0, 0, w, h); for (let k = 0; k < 4; k++) { const x = (w * (k + 0.5)) / 4; rose(x, h * 0.42, w * 0.11, 1); for (const [dx, y] of [[-6, 0.72], [6, 0.72], [0, 0.85]]) dome(x + dx, h * y, 6, 6, 0.4, 0.9); } });
  on('folds', (w, h) => {                                                       // heavy cloth: long folds that fan out downwards, broad and narrow in turn
    const L = Array.from({ length: 15 }, (_, k) => [(k + 0.5 + (rnd() - 0.5) * 0.7) / 15, 0.5 + 0.5 * rnd(), rnd() * 6]); const D = c.getImageData(ORN.folds[0], ORN.folds[1], w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let q = 0; for (const [m, a, p] of L) { const f = x / w - 0.5 - (m - 0.5) * (0.62 + (0.62 * y) / h) - 0.012 * Math.sin((y / h) * 5 + p), g = f / (0.016 + (0.012 * y) / h); q += a * Math.exp(-g * g); } const i = 4 * (y * w + x), z = 255 * Math.min(0.92, 0.36 + 0.42 * q); D.data[i] = D.data[i + 1] = D.data[i + 2] = z; D.data[i + 3] = 255; }
    c.putImageData(D, ORN.folds[0], ORN.folds[1]); });
  on('flutes', (w, h) => { for (let k = 0; k < 40; k++) { const x = (w * (k + 0.5)) / 40, g = c.createLinearGradient(x - w / 80, 0, x + w / 80, 0); for (const [q, z] of [[0, 0.62], [0.12, 0.5], [0.3, 0.32], [0.5, 0.26], [0.7, 0.32], [0.88, 0.5], [1, 0.62]]) g.addColorStop(q, g8(z)); c.fillStyle = g; c.fillRect(x - w / 80, 0, w / 40, h); } });
  return cv;
}
