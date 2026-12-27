// Beau-Rivage Palace, what the surveyed shell does not show (mon1), Node-safe: the lake front of the east house (1861) with its verandas and the dome of the rotunda.
// Laser 2025: planes of the five parts of the front, cornices, parapet, slabs of the balconies, roofs of the verandas, portico, flag poles, profile of the dome.
// Photos of 2012 and 2015 (Commons, category of the hotel): three + four + five + four + three windows on three floors and an attic, which of them have balconies, the name over the third floor,
// parapet with palmettes, portico of four columns between piers, dark glazed verandas with white blinds, yellow awnings, round windows under stone arches in the dome.
// ASSUMED: the positions of the windows inside a part (read off a photo taken at an angle, evenly spaced), the ground floor of the east pavilion (behind the awnings), the backs of the verandas.
// Frame: u along the front to the east, y up, c outward to the lake.
import { rgb, frame, subtractRects } from './geom.js';
import { strokes, strokeQuad, textWidth } from '../../core/letters.js';

const A = 0.0905, O = [-265, 690], T = [Math.cos(A), -Math.sin(A)], NV = [Math.sin(A), Math.cos(A)];
export const lakeAt = (u, c) => [O[0] + T[0] * u + NV[0] * c, O[1] + T[1] * u + NV[1] * c];
export const lakeUC = (x, z) => [(x - O[0]) * T[0] + (z - O[1]) * T[1], (x - O[0]) * NV[0] + (z - O[1]) * NV[1]];
export const LAKE = {
  // parts from west to east: ends, plane of the wall, top of the attic, windows, balcony [from, to], windows on it
  parts: [
    { key: 'pavilion', u: [-25.5, -14.7], c: 5.4, top: 402.9, win: [-22.9, -20.15, -17.4], balcony: [-21.7, -18.5] },
    { key: 'wing', u: [-14.7, -0.9], c: 4.5, top: 402.3, win: [-13.1, -9.6, -5.9, -2.4], balcony: [-11.2, -4.3] },
    { key: 'middle', u: [-0.9, 15.8], c: 5.3, top: 404.2, win: [1.85, 4.6, 7.45, 10.3, 13.05], balcony: [2.5, 12.4] },
    { key: 'wing', u: [15.8, 30.3], c: 4.3, top: 402.3, win: [17.4, 21.5, 25.1, 28.8], balcony: [20.0, 26.6] },
    { key: 'pavilion', u: [30.3, 41.0], c: 5.1, top: 402.9, win: [32.9, 35.65, 38.4], balcony: [34.1, 37.2] },
  ],
  foot: 379.6, rows: { a: [387.95, 390.6], b: [391.62, 394.05], c: [395.4, 397.7], attic: [400.35, 401.75] },
  slabs: [391.55, 395.3], cornice: 399.6, name: 398.45,
  verandas: [{ u: [-20.3, -14.7], c: 11.0, y: 387.9 }, { u: [-14.7, -0.9], c: 9.7, y: 387.25 }, { u: [15.8, 30.3], c: 9.5, y: 387.25, awning: true }],
  floor: 381.75, garden: 380.36, portico: { c: 10.1, y: 387.7, columns: [3.0, 6.0, 9.0, 12.0], piers: [-0.45, 15.35] }, poles: [-0.6, 15.6], pole: 412.7, rotunda: 387.45,
};
export const DOME = { x: -302.05, z: 703.3, y0: 387.3, prof: [[9.35, 390.6], [9.0, 391.4], [8.2, 392.7], [7.3, 393.8], [6.3, 394.75], [5.3, 395.5]], drum: 4.75, top: 397.6, cap: 398.4, spire: 402.2, windows: 8 };

/** Takes the lake front of the east house, its verandas and the drum out of the surveyed shell, with everything the plan hung on them. */
export function dressLake(b) {
  if (b.key !== 'beaurivage' || b.lake) return;
  b.lake = true;
  const o = b.origin, n = b.tri.length / 3, V = (i) => [o[0] + b.pos[3 * i] / 100, o[1] + b.pos[3 * i + 1] / 100, o[2] + b.pos[3 * i + 2] / 100], keep = [], left = new Set(), lost = new Set();
  for (let t = 0; t < n; t++) {
    const P = [V(3 * t), V(3 * t + 1), V(3 * t + 2)], q = P.map((p) => lakeUC(p[0], p[2])), roof = b.tri[3 * t] === 9, ref = b.tri[3 * t + 1], hi = Math.max(...P.map((p) => p[1])), lo = Math.min(...P.map((p) => p[1]));
    const front = q.every(([u, c]) => c > 3.4 && c < 12 && u > -26.2 && u < 43), east = !roof && b.facets[ref]?.r === 'east';
    const drum = P.every((p) => Math.hypot(p[0] - DOME.x, p[2] - DOME.z) < 9.8) && lo > 387.2;
    if ((front && (!roof && hi > 395 && q.every(([, c]) => c > 4) || roof && lo > 398 && hi < 401 && q.every(([, c]) => c > 4.3) || (east ? hi > 386 : roof && hi < 389 && lo > 384 && q.every(([u]) => u > -20.5)))) || drum) { if (!roof) lost.add(ref); } else { keep.push(t); if (!roof) left.add(ref); }
  }
  const pos = new Int16Array(keep.length * 9), tri = [];
  keep.forEach((t, i) => { for (let k = 0; k < 9; k++) pos[9 * i + k] = b.pos[9 * t + k]; tri.push(b.tri[3 * t], b.tri[3 * t + 1], b.tri[3 * t + 2]); });
  // the flat roof of the glazed restaurant lies at 387.45 (laser), the shell has it up to 1.2 m higher: over the white band of the dome
  for (let i = 0; i < pos.length; i += 3) { const x = o[0] + pos[i] / 100, y = o[1] + pos[i + 1] / 100, z = o[2] + pos[i + 2] / 100, r = Math.hypot(x - DOME.x, z - DOME.z); if (y > LAKE.rotunda && y < 389.6 && r > 9.5 && r < 25 && z > 703) pos[i + 1] = Math.round((LAKE.rotunda - o[1]) * 100); }
  for (const f of b.facets) if (f.r === 'rotunda' && f.y[1] > LAKE.rotunda) f.y[1] = LAKE.rotunda;
  b.pos = pos; b.tri = tri;
  const gone = (f) => lost.has(f) && !left.has(f), clean = (l) => l.filter((q) => !gone(q[0]));
  b.windows = clean(b.windows); b.courses = clean(b.courses); b.dormers = clean(b.dormers); b.balconies = b.balconies.filter((q) => !gone(Array.isArray(q) ? q[0] : q.f));
  b.lakeGone = [...lost].filter(gone);
}

const K = {
  wall: rgb('#d6d5ce'), stone: rgb('#c6c0aa'), pale: rgb('#d2cdbb'), wood: rgb('#4b2f22'), iron: rgb('#2b2f2e'), steel: rgb('#22282a'), blind: rgb('#cfcfca'), yellow: rgb('#d3a527'), letter: rgb('#6b5638'), shade: rgb('#3a3c3b'),
  glass: rgb('#20262b', 0.55), slab: rgb('#a8a69d'), slate: rgb('#3f444b'), zinc: rgb('#6b7278'), white: rgb('#e6e6e2'), red: rgb('#c0231e'), green: rgb('#1f7a43'), step: rgb('#97968f'),
};

/** Iron rail for a front with the frame F(u, y, c), N outward, S along u: from u0 to u1 at c, with returns to the wall at c0 (null: none). */
export const railOn = ({ B, F, N, S, near, iron }) => (u0, u1, y, c, c0, h = 0.95) => {
  const box = (a0, a1, y0, y1, e0, e1, skip) => B.box(F, a0, a1, y0, y1, e0, e1, skip), neg = (v) => v.map((q) => -q);
  B.set('paint', iron, 0); const st = near ? 0.14 : 0.7, e = near ? 0.01 : 0.035;
  box(u0, u1, y + h - 0.04, y + h, c - 0.04, c, []); box(u0, u1, y + 0.08, y + 0.11, c - 0.03, c, []); if (near) box(u0, u1, y + h - 0.24, y + h - 0.22, c - 0.03, c, []);
  const n = Math.max(1, Math.round((u1 - u0) / st)); for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; B.quad(F(u - e, y, c - 0.015), F(u + e, y, c - 0.015), F(u + e, y + h, c - 0.015), F(u - e, y + h, c - 0.015), N); }
  if (c0 === null) return;
  for (const u of [u0, u1]) { box(u - 0.02, u + 0.02, y + h - 0.04, y + h, c0, c, []); const m = Math.max(1, Math.round((c - c0) / st)); for (let i = 1; i < m; i++) { const q = c0 + ((c - c0) * i) / m; B.quad(F(u, y, q - e), F(u, y, q + e), F(u, y + h, q + e), F(u, y + h, q - e), u === u0 ? neg(S) : S); } }
};

/** Generator: lake front and dome. lib: { STONE, ROOF } of build.js. */
export function* lakeFront(B, b, near, { STONE, ROOF }) {
  const L = LAKE, stone = (c, k = STONE.trim) => B.set('stone', c, k), paint = (c) => B.set('paint', c, 0), glass = (c = K.glass) => B.set('glass', c, 0);
  const F = (u, y, c) => { const p = lakeAt(u, c); return [p[0], y, p[1]]; }, N = [NV[0], 0, NV[1]], S = [T[0], 0, T[1]], neg = (v) => v.map((q) => -q);
  const box = (u0, u1, y0, y1, c0, c1, skip = ['c0']) => B.box(F, u0, u1, y0, y1, c0, c1, skip);
  const pane = (u0, u1, y0, y1, c) => B.quad(F(u0, y0, c), F(u1, y0, c), F(u1, y1, c), F(u0, y1, c), N);
  const rail = railOn({ B, F, N, S, near, iron: K.iron });
  const roller = (u0, u1, y, c, out = 0.55) => { paint(K.yellow); B.quad(F(u0, y, c + 0.04), F(u1, y, c + 0.04), F(u1, y - 0.16, c + out), F(u0, y - 0.16, c + out), [N[0], 1, N[2]]); B.quad(F(u0, y, c + 0.04), F(u1, y, c + 0.04), F(u1, y - 0.16, c + out), F(u0, y - 0.16, c + out), [0, -1, 0]); pane(u0, u1, y - 0.36, y - 0.16, c + out); };
  const window = (u, [y0, y1], w, c, french) => {
    const h = w / 2, d = near ? c - 0.24 : c + 0.02; glass(); pane(u - h, u + h, y0, y1, d); if (!near) return;
    stone(K.pale); for (const s of [-1, 1]) B.quad(F(u + s * h, y0, c), F(u + s * h, y0, d), F(u + s * h, y1, d), F(u + s * h, y1, c), s < 0 ? S : neg(S)); B.quad(F(u - h, y1, c), F(u + h, y1, c), F(u + h, y1, d), F(u - h, y1, d), [0, -1, 0]); B.quad(F(u - h, y0, c), F(u + h, y0, c), F(u + h, y0, d), F(u - h, y0, d), [0, 1, 0]);
    paint(K.wood); for (const a of [-h + 0.05, 0, h - 0.05]) box(u + a - 0.05, u + a + 0.05, y0, y1, d, d + 0.06); for (const y of [y0, y1 - 0.1, ...(french ? [y1 - 0.65, y0 + 0.55] : [])]) box(u - h, u + h, y, y + 0.09, d, d + 0.05);
    stone(K.stone); for (const s of [-1, 1]) box(u + s * (h + 0.1) - 0.1, u + s * (h + 0.1) + 0.1, y0, y1, c, c + 0.05); box(u - h - 0.2, u + h + 0.2, y1, y1 + 0.2, c, c + 0.06); if (y1 - y0 > 2) box(u - h - 0.3, u + h + 0.3, y1 + 0.2, y1 + 0.32, c, c + 0.17);
  };
  const cornice = (u0, u1, y, c, out, blocks) => { stone(K.stone); box(u0, u1, y - 0.62, y - 0.5, c, c + 0.1); box(u0 - out * 0.4, u1 + out * 0.4, y - 0.26, y - 0.14, c, c + out * 0.85); box(u0 - out * 0.5, u1 + out * 0.5, y - 0.14, y, c - 0.3, c + out); if (near && blocks) for (let u = u0 + 0.2; u < u1; u += 0.55) box(u, u + 0.2, y - 0.46, y - 0.26, c, c + out * 0.75, ['c0', 'b1']); };

  // ---------------------------------------------------------------- the five parts of the front
  const cs = L.parts.map((p) => p.c);
  for (const [i, p] of L.parts.entries()) {
    const [u0, u1] = p.u, c = p.c, mid = p.key === 'middle', R = L.rows, wins = [];
    for (const u of p.win) wins.push([u, R.a, 1.35, true], [u, R.b, 1.2, false], [u, R.c, 1.2, false], [u, R.attic, 1.05, false]);
    if (i === 4) for (const u of p.win) wins.push([u, [380.9, 384.2], 1.5, true]);
    const top = mid ? 403.4 : p.top - 0.1, doors = mid ? [[1.2, 4.4], [5.0, 9.9], [10.5, 13.7]].map(([a, e]) => [a, e, L.floor, 386.2]) : [];
    stone(K.wall, STONE.plaster); B.uvf = (q) => [q[0] * T[0] + q[2] * T[1], q[1]];
    for (const pc of subtractRects([[u0, L.foot], [u1, L.foot], [u1, top], [u0, top]], near ? [...wins.map(([u, y, w]) => [u - w / 2, u + w / 2, ...y]), ...doors] : [])) B.poly(pc.map(([u, y]) => F(u, y, c)), N);
    B.uvf = null;
    for (const [u, e, d] of [[u0, i ? cs[i - 1] : 2.5, neg(S)], [u1, i < 4 ? cs[i + 1] : 2.5, S]]) if (e < c) B.quad(F(u, L.foot, e), F(u, L.foot, c), F(u, top, c), F(u, top, e), d); // returns to the parts that stand back
    if (top > 402.6) for (const [u, d] of [[u0, neg(S)], [u1, S]]) B.quad(F(u, 401.8, 1), F(u, 401.8, c), F(u, top, c), F(u, top, 1), d);
    for (const w of wins) window(w[0], w[1], w[2], c, w[3]);
    for (const [a, e, y0, y1] of doors) { glass(); pane(a, e, y0, y1, near ? c - 0.3 : c + 0.02); paint(K.steel); const k = Math.round((e - a) / 1.1); for (let j = 0; j <= k; j++) { const u = a + ((e - a) * j) / k; box(u - 0.05, u + 0.05, y0, y1, near ? c - 0.3 : c, c - 0.2 + (near ? 0 : 0.25)); } }
    yield;
    // banded strips at the corners, courses, cornice, attic
    if (p.key !== 'wing') for (const u of [u0, u1 - 0.95]) { stone(K.stone); if (near) for (let y = 380.4; y < 398.6; y += 0.62) box(u, u + 0.95, y, y + 0.56, c, c + 0.12); else box(u, u + 0.95, 380.4, 398.9, c, c + 0.12); }
    stone(K.pale); for (const y of [391.1, 394.95]) box(u0, u1, y, y + 0.16, c, c + 0.08);
    if (mid) {
      cornice(u0, u1, 399.2, c, 0.35, false); cornice(u0, u1, 403.55, c, 0.75, true);
      stone(K.stone); box(u0 + 0.9, u1 - 0.9, 403.55, 403.95, c - 0.1, c + 0.3, []);
      const n = near ? 26 : 9, st = (u1 - u0 - 2.4) / n; for (let k = 0; k < n; k++) { const m = u0 + 1.2 + (k + 0.5) * st, w = st * 0.42; B.poly([[-w, 0], [w, 0], [w, 0.12], [w * 0.5, 0.27], [0, 0.31], [-w * 0.5, 0.27], [-w, 0.12]].map(([a, y]) => F(m + a, 403.95 + y, c + 0.3)), N); B.poly([[-w, 0], [w, 0], [0, 0.31]].map(([a, y]) => F(m + a, 403.95 + y, c + 0.2)), neg(N)); }
      for (const u of L.poles) { box(u - 0.45, u + 0.45, 403.55, 404.6, c - 0.55, c + 0.35, []); box(u - 0.52, u + 0.52, 404.6, 404.72, c - 0.62, c + 0.42, []); const q = F(u, 0, c - 0.1); B.cyl(q[0], q[2], 404.72, 405.05, 0.3, 0.12, near ? 10 : 6); paint(K.white); B.cyl(q[0], q[2], 405, L.pole, 0.06, 0.04, near ? 6 : 4); }
      const [ug, ur] = L.poles, y0 = L.pole - 1.75, cc = c - 0.1, flag = (u, a, e, f, g, col, o = 0) => { paint(col); for (const d of [N, neg(N)]) B.quad(F(u + a, y0 + f, cc + o * Math.sign(d[2])), F(u + e, y0 + f, cc + o * Math.sign(d[2])), F(u + e, y0 + g, cc + o * Math.sign(d[2])), F(u + a, y0 + g, cc + o * Math.sign(d[2])), d); };
      flag(ug, 0.06, 1.66, 0.8, 1.6, K.white); flag(ug, 0.06, 1.66, 0, 0.8, K.green); flag(ur, 0.06, 1.66, 0, 1.6, K.red); flag(ur, 0.36, 1.36, 0.64, 0.96, K.white, 0.01); flag(ur, 0.7, 1.02, 0.3, 1.3, K.white, 0.01); // the flags of the canton and of the country
      stone(K.pale); box(p.balcony[0] + 0.3, p.balcony[1] - 0.3, 398.2, 399.0, c, c + 0.1);
      paint(K.letter); const text = 'BEAU RIVAGE', h = 0.46, k = 5.6 / textWidth(text, h); if (near) for (const l of strokes(text, h)) B.poly(strokeQuad(l, h * 0.17).map(([a, y]) => F(7.45 + a * k, L.name - 0.1 + y, c + 0.13)), N);
    } else {
      cornice(u0, u1, L.cornice, c, 0.65, true); stone(K.pale); box(u0 - 0.1, u1 + 0.1, p.top - 0.22, p.top, c - 1.6, c + 0.22, []);
      if (near) for (let k = 0; k + 1 < p.win.length; k++) { const m = (p.win[k] + p.win[k + 1]) / 2, w = (p.win[k + 1] - p.win[k]) / 2 - 0.85; if (w > 0.2) for (const [a, e, y, z] of [[-w, w, 400.4, 400.46], [-w, w, 401.64, 401.7], [-w, -w + 0.06, 400.4, 401.7], [w - 0.06, w, 400.4, 401.7]]) box(m + a, m + e, y, z, c, c + 0.04); }
    }
    // balconies on brackets with their awnings; low rails before the other windows
    for (const [k, y] of L.slabs.entries()) {
      const [e0, e1] = p.balcony, out = 1.25; stone(K.stone); box(e0, e1, y - 0.18, y, c, c + out); for (let u = e0 + 0.35, m = Math.max(1, Math.round((e1 - e0) / 2.6)), j = 0; j <= m; j++) { const q = u + ((e1 - e0 - 0.7) * j) / m; box(q - 0.13, q + 0.13, y - 0.6, y - 0.18, c, c + 0.75); box(q - 0.13, q + 0.13, y - 0.95, y - 0.6, c, c + 0.4); }
      rail(e0 + 0.05, e1 - 0.05, y, c + out - 0.06, c); roller(e0 + 0.15, e1 - 0.15, y - 0.2, c + 0.3, 0.75);
      for (const u of p.win) if (u < e0 || u > e1) { stone(K.stone); box(u - 0.85, u + 0.85, y - 0.12, y + 0.05, c, c + 0.36); if (near) for (const s of [-0.6, 0.6]) box(u + s - 0.1, u + s + 0.1, y - 0.42, y - 0.12, c, c + 0.26); rail(u - 0.8, u + 0.8, y + 0.05, c + 0.32, near ? c : null, 0.62); if (!k) roller(u - 0.95, u + 0.95, y - 0.3, c, 0.5); }
    }
    if (!mid) roller(p.balcony[0] + 0.3, p.balcony[1] - 0.3, 398.5, c, 0.6);
    yield;
  }

  // ---------------------------------------------------------------- verandas
  for (const [i, v] of L.verandas.entries()) {
    const [u0, u1] = v.u, c1 = v.c, back = Math.min(...L.parts.filter((p) => p.u[0] < u1 && p.u[1] > u0).map((p) => p.c)), y = v.y, n = Math.round((u1 - u0) / 1.55), f = y - 0.75;
    B.set('roof', K.zinc, ROOF.zinc, 0); B.quad(F(u0, y, back), F(u1, y, back), F(u1, y, c1), F(u0, y, c1), [0, 1, 0]);
    paint(K.steel); box(u0, u1, f, y, c1 - 0.3, c1, []); box(u0 - 0.05, u1 + 0.05, y - 0.12, y + 0.05, c1 - 0.3, c1 + 0.14, []);
    stone(K.slab, STONE.ashlar); box(u0, u1, L.foot, L.floor + 0.05, back, c1 + 0.02, []);
    for (const [u, d] of [[u0, neg(S)], [u1, S]]) { glass(); B.quad(F(u, L.floor, back), F(u, L.floor, c1 - 0.1), F(u, f, c1 - 0.1), F(u, f, back), d); paint(K.steel); B.quad(F(u, f, back), F(u, f, c1), F(u, y, c1), F(u, y, back), d); }
    glass(); pane(u0, u1, L.floor, f, c1 - 0.12);
    for (let k = 0; k <= n; k++) { const u = u0 + ((u1 - u0) * k) / n; paint(K.steel); box(u - 0.06, u + 0.06, L.floor, f, c1 - 0.16, c1, ['c0', 'b0', 'b1']); if (k < n && !v.awning) { paint(K.blind); pane(u + 0.1, u + (u1 - u0) / n - 0.1, f - 2.25, f - 0.05, c1 + 0.03); } } // white blinds, let down
    if (v.awning) { // the long yellow awning over the terrace, on to the pavilion
      const a0 = u0 + 0.6, a1 = 39.8, st = near ? 6 : 2; paint(K.yellow); for (let k = 0; k < st; k++) { const s0 = a0 + ((a1 - a0) * k) / st + 0.05, s1 = a0 + ((a1 - a0) * (k + 1)) / st - 0.05; for (const d of [[0, 1, 0], [0, -1, 0]]) B.quad(F(s0, f + 0.5, c1), F(s1, f + 0.5, c1), F(s1, f - 0.75, c1 + 3.1), F(s0, f - 0.75, c1 + 3.1), d); pane(s0, s1, f - 1.0, f - 0.75, c1 + 3.1); }
      paint(K.steel); box(u1, a1, f + 0.35, f + 0.6, c1 - 0.2, c1, []); for (const u of [u1 + 0.1, 35.6, a1 - 0.1]) box(u - 0.07, u + 0.07, L.garden - 0.5, f + 0.4, c1 - 0.16, c1 - 0.02, []);
    }
    rail(u0 + 0.05, u1 - 0.05, y + 0.02, i ? back + 2.1 : c1 - 0.15, i ? back : null);
    yield;
  }
  { const p = L.parts[4]; stone(K.stone); box(p.u[0], p.u[1], 387.35, 387.55, p.c, 6.4); rail(p.u[0] + 0.1, p.u[1] - 0.1, 387.55, 6.3, p.c); }

  // ---------------------------------------------------------------- portico, steps to the garden
  const P = L.portico, m = L.parts[2];
  stone(K.stone); box(m.u[0] - 0.15, m.u[1] + 0.15, P.y - 0.62, P.y - 0.14, m.c, P.c, []); box(m.u[0] - 0.3, m.u[1] + 0.3, P.y - 0.14, P.y, m.c, P.c + 0.2, []);
  stone(K.slab, STONE.ashlar); box(m.u[0], m.u[1], L.foot, L.floor, m.c, P.c + 0.15, []);
  stone(K.white);
  for (const u of P.columns) { const q = F(u, 0, P.c - 0.55), y = P.y - 0.62, sg = near ? 16 : 7; B.cyl(q[0], q[2], L.floor + 0.22, y - 0.3, 0.33, 0.28, sg); box(u - 0.42, u + 0.42, L.floor, L.floor + 0.1, P.c - 0.97, P.c - 0.13, []); B.cyl(q[0], q[2], L.floor + 0.1, L.floor + 0.22, 0.4, 0.36, sg); B.cyl(q[0], q[2], y - 0.3, y - 0.14, 0.29, 0.38, sg); box(u - 0.42, u + 0.42, y - 0.14, y, P.c - 0.97, P.c - 0.13, []); }
  for (const u of P.piers) { box(u - 0.42, u + 0.42, L.floor, P.y - 0.62, P.c - 0.98, P.c - 0.1, []); box(u - 0.5, u + 0.5, L.floor, L.floor + 0.35, P.c - 1.06, P.c - 0.02, []); box(u - 0.5, u + 0.5, P.y - 0.9, P.y - 0.62, P.c - 1.06, P.c - 0.02, []); }
  paint(K.yellow); pane(m.u[0] + 0.9, m.u[1] - 0.9, P.y - 0.98, P.y - 0.6, P.c + 0.06); B.quad(F(m.u[0] + 0.9, P.y - 0.62, P.c), F(m.u[1] - 0.9, P.y - 0.62, P.c), F(m.u[1] - 0.9, P.y - 0.66, P.c + 0.06), F(m.u[0] + 0.9, P.y - 0.66, P.c + 0.06), [0, 1, 0]);
  const posts = [m.u[0] + 0.2, 2.0, 4.85, 7.45, 10.05, 12.9, m.u[1] - 0.2]; stone(K.pale); for (const u of posts) box(u - 0.17, u + 0.17, P.y, P.y + 1.0, P.c - 0.28, P.c + 0.06, []); box(m.u[0], m.u[1], P.y + 1.0, P.y + 1.1, P.c - 0.3, P.c + 0.08, []);
  for (let k = 0; k + 1 < posts.length; k++) rail(posts[k] + 0.17, posts[k + 1] - 0.17, P.y, P.c - 0.1, null, 0.98);
  for (const u of [posts[0], posts[6]]) { paint(K.iron); box(u - 0.02, u + 0.02, P.y + 0.9, P.y + 0.95, m.c, P.c, []); box(u - 0.02, u + 0.02, P.y + 0.45, P.y + 0.48, m.c, P.c, []); }
  stone(K.step); const n = 9, rise = (L.floor - L.garden) / n; for (let k = 1; k < n; k++) box(0.2, 14.7, L.foot, L.floor - k * rise, P.c + 0.1, P.c + 0.15 + k * 0.36, ['c0', 'b0']);
  yield;
  yield* dome(B, near, { STONE, ROOF, stone, paint, glass });
}

/** The dome of the rotunda: white band with eight round windows under arches that cut into the slate, ribs, small drum with its cap and spire. */
function* dome(B, near, { STONE, ROOF, stone, paint, glass }) {
  const D = DOME, seg = near ? 48 : 16, [r0, y1] = D.prof[0], ring = (r, y, a) => [D.x + r * Math.cos(a), y, D.z + r * Math.sin(a)];
  stone(K.white, STONE.plaster); B.cyl(D.x, D.z, D.y0, y1, r0, r0, seg); stone(K.pale); B.cyl(D.x, D.z, y1 - 0.12, y1 + 0.12, r0 + 0.12, r0 + 0.2, seg); B.cyl(D.x, D.z, y1 + 0.12, y1 + 0.2, r0 + 0.2, r0 - 0.1, seg);
  let v = 0;
  for (let i = 0; i + 1 < D.prof.length; i++) {
    const [ra, ya] = D.prof[i], [rb, yb] = D.prof[i + 1], dv = Math.hypot(ra - rb, yb - ya), v0 = v, k = (ra - rb) / dv, h = (yb - ya) / dv; B.set('roof', K.slate, ROOF.slate, 0);
    B.uvf = (p) => [Math.atan2(p[2] - D.z, p[0] - D.x) * 7, Math.abs(p[1] - ya) < 1e-6 ? v0 : v0 + dv]; B.np = (p) => { const l = Math.hypot(p[0] - D.x, p[2] - D.z) || 1; return [((p[0] - D.x) / l) * h, k, ((p[2] - D.z) / l) * h]; };
    for (let s = 0; s < seg; s++) { const a = (s / seg) * 2 * Math.PI, e = ((s + 1) / seg) * 2 * Math.PI, m = (a + e) / 2; B.quad(ring(ra, ya, a), ring(ra, ya, e), ring(rb, yb, e), ring(rb, yb, a), [Math.cos(m), 0.5, Math.sin(m)]); }
    B.uvf = null; B.np = null; v += dv;
  }
  yield;
  for (let w = 0; w < D.windows; w++) {
    const a = 0.2445 + Math.PI / 2 + ((w + 0.0) / D.windows) * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), F = frame([D.x + ca * r0, 0, D.z + sa * r0], -sa, ca, ca, sa), N = [ca, 0, sa], cy = 390.15, R = 1.55, n = near ? 14 : 7;
    const arc = (r) => Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI * (1 - i / n); return [r * Math.cos(t), cy + r * Math.sin(t)]; }), o = arc(R), q = arc(R - 0.3);
    stone(K.white, STONE.plaster); B.poly([F(-R, 387.6, 0.2), F(R, 387.6, 0.2), ...o.slice().reverse().map(([x, y]) => F(x, y, 0.2))], N); // the arched gable
    stone(K.pale); for (let i = 0; i < n; i++) { B.quad(F(...o[i], 0.34), F(...o[i + 1], 0.34), F(...q[i + 1], 0.34), F(...q[i], 0.34), N); B.quad(F(...o[i], 0.34), F(...o[i + 1], 0.34), F(...o[i + 1], -1.9), F(...o[i], -1.9), [ca * 0.01 - sa * o[i][0], o[i][1] - cy + 0.1, sa * 0.01 + ca * o[i][0]]); B.quad(F(...q[i], 0.34), F(...q[i + 1], 0.34), F(...q[i + 1], 0.2), F(...q[i], 0.2), [sa * q[i][0], cy - q[i][1] - 0.1, -ca * q[i][0]]); }
    const eye = (r, c, y = 389.75, k = near ? 16 : 8) => Array.from({ length: k }, (_, i) => F(r * Math.cos((i / k) * 2 * Math.PI), y + r * Math.sin((i / k) * 2 * Math.PI), c)); stone(K.stone); B.poly(eye(0.72, 0.25), N); glass(); B.poly(eye(0.52, 0.28), N);
    if (near) { paint(K.steel); B.quad(F(-0.52, 389.73, 0.3), F(0.52, 389.73, 0.3), F(0.52, 389.77, 0.3), F(-0.52, 389.77, 0.3), N); B.quad(F(-0.02, 389.23, 0.3), F(0.02, 389.23, 0.3), F(0.02, 390.27, 0.3), F(-0.02, 390.27, 0.3), N); }
    B.set('roof', K.zinc, ROOF.zinc, 0); const b = a + Math.PI / D.windows, tx = -Math.sin(b) * 0.16, tz = Math.cos(b) * 0.16; // rib between two windows
    for (let i = 0; i + 1 < D.prof.length; i++) { const p = ring(D.prof[i][0] + 0.12, D.prof[i][1] + 0.08, b), e = ring(D.prof[i + 1][0] + 0.12, D.prof[i + 1][1] + 0.08, b); B.quad([p[0] - tx, p[1], p[2] - tz], [p[0] + tx, p[1], p[2] + tz], [e[0] + tx, e[1], e[2] + tz], [e[0] - tx, e[1], e[2] - tz], [Math.cos(b), 0.7, Math.sin(b)]); }
  }
  yield;
  const c = (y, z, r, s) => { B.set('roof', K.zinc, ROOF.zinc, 0); B.cyl(D.x, D.z, y, z, r, s, near ? 16 : 8); };
  c(395.4, 395.6, 5.6, 5.5); c(395.6, 395.75, 5.5, D.drum); c(395.6, 397.0, D.drum, D.drum - 0.2); c(397.0, 397.35, D.drum - 0.2, 5.05); c(397.35, D.top, 5.05, 4.9); c(D.top, D.cap, 4.9, 1.7); c(D.cap, 399.0, 0.95, 0.75); c(399.0, 399.25, 1.0, 0.95); c(399.25, 400.3, 0.8, 0.3); c(400.3, 401.2, 0.3, 0.1); c(401.2, D.spire + 2.2, 0.07, 0.03);
}
