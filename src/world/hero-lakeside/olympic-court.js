// The forecourt of the Olympic Museum and what belongs to it in the park (w19, report 122): slabs, the four dark pools with the eight columns, hedges,
// the two sails on the terrace, the canal below the lawn with its parasols. Node-safe.
// Plan frame of the museum: a along the façade, b towards the lake. Outlines: aerial photo of 2023 (10 cm); levels and steps: laser survey of 2025;
// materials and shapes: free photos 2016 to 2025. Estimated: heights of columns (from people beside them), hedges and sails. (Berrocal's torsos beside it: props/park-models.js.)
import { hex, mix, rnd, localFrame } from './kit.js';
import { DOMES, greenRings } from './olympic-green.js';

const C = {
  slab: hex('#bdbbb5'), joint: hex('#7b7a75'), court: hex('#b0aea7'), rim: hex('#2a2c2d'), water: [0.10, 0.115, 0.12], canal: [0.2, 0.24, 0.2], foam: hex('#eef3f4'), column: hex('#d9d8d3'),
  hedge: hex('#2c3719'), hedge2: hex('#3b4320'), sail: hex('#f1efe9'), mast: hex('#c9cbca'), stone: hex('#c6c2b8'), pole: hex('#5a5c5d'), yew: hex('#232d14'), stand: hex('#1f5aa6'), lath: hex('#e2d9a0'), basin: hex('#8d8f84'),
};

/** Everything in plan metres [a0, b0, a1, b1] unless said otherwise. */
export const COURT = {
  // paved pieces between the flights of steps (these are in pipeline/stairs/by_hand.json: 1494542518, 151, 1494542504, 1202852499)
  slabs: [[18.7, 46.9, 34.1, 59.3], [22.2, 59.3, 30.7, 69.6], [16.1, 71.4, 33.2, 75.5], [22.5, 77.3, 31.7, 81.2], [26.1, 81.2, 35.4, 85.7], [23.8, 85.7, 31.6, 90.9],
    [12.2, 54.2, 18.7, 59.3], [5, 64.8, 14.6, 71.4], [10, 62.4, 14.6, 64.8], [-4, 66.6, 5, 71.4], [-4, 71.4, 14.6, 74], [34.1, 56.8, 54, 60.5]],
  // the court with the flame, 0.65 m lower: level, slabs (the steps in its south-east corner stay free), low walls [a0, b0, a1, b1] where the way outside falls off
  flame: { y: 393.4, slabs: [[35.2, 62.0, 49.4, 68.8], [35.2, 68.8, 47.5, 71]], walls: [[38.5, 71, 47.5, 71.3], [49.4, 62.3, 49.7, 68.8]] },
  // [a0, b0, a1, b1, jets on its middle line]
  pools: [[18.8, 59.3, 22.1, 71.2, [62.2, 66.7]], [30.8, 59.3, 33.9, 71.2, [62.2, 66.7]], [30.7, 47.5, 34.1, 56.7, []], [18.8, 47.4, 22.1, 56.7, []]],
  cascade: [69.4, 71.35],                     // the two long pools go down in three black steps beside the flight
  columns: [[19.05, 60.0, 5.3], [19.0, 64.5, 5.6], [18.95, 69.0, 5.9], [32.5, 60.0, 5.3], [32.45, 64.45, 5.6], [32.4, 69.0, 5.9], [18.95, 55.45, 5.1], [32.45, 55.5, 5.1]],
  r: 0.44,
  // [points [a, b] …], width, height over the ground, or over `y`
  hedges: [
    { p: [[17.4, 60.4], [17.4, 71.2]], w: 1.1, h: 0.85 }, { p: [[34.6, 60.6], [34.6, 71.1]], w: 1.1, h: 0.85 },
    { p: [[17.3, 43.6], [17.3, 50.6]], w: 1.2, h: 1.1, y: 399.5 }, { p: [[16.7, 44.3], [35.3, 44.3]], w: 1.3, h: 1.1, y: 399.5 }, { p: [[34.7, 44.9], [34.7, 50.9]], w: 1.2, h: 1.1, y: 399.5 },
    { p: [[34.7, 50.9], [48.8, 50.9]], w: 1.3, h: 1.1, y: 399.5 }, { p: [[7.1, 50.9], [17.3, 50.9]], w: 1.3, h: 1.1, y: 399.5 }, { p: [[48.3, 44.6], [48.3, 50.4]], w: 1.2, h: 1.1, y: 399.5 },
    { p: [[36, 85.8], [47.5, 85.8]], w: 0.9, h: 0.7 },
  ],
  // the two sails over the restaurant's terrace: corners [a, b, height over the terrace]
  sails: [[[9.2, 44.2, 4.2], [15.4, 43.8, 2.9], [16.5, 49.9, 4.2], [7.4, 50, 2.9]], [[35.9, 44.2, 4.2], [46.5, 43.8, 2.9], [47.9, 49.5, 4.2], [35.4, 49.2, 2.9]]],
  terrace: 399.5,
  // the canal below the lawn: middle line in world metres, half its width; parasols of the kiosk [x, z, side]
  canal: { p: [[-33.4, 728.0], [-8.3, 737.3]], w: 0.95, beside: [[-3.3, -1.15], [1.15, 1.95]], rim: 382.40, water: 382.13 },      // (levels: laser; the ground opens for it: flight 152 in pipeline/stairs/by_hand.json)
  // the bar at the height of the world record of 1993, 2.45 m, across the end of the running track: its two stands
  bar: { p: [[-44.6, 644.6], [-44.05, 640.4]], y: 2.45 },
  parasols: [[-35.6, 721.0, 2.5], [-33.4, 721.9, 2.5], [-31.1, 722.8, 2.5], [-28.2, 724.0, 2.5], [-36.9, 727.0, 2.5]],
  // places beside the long stairs where the statues stand [middle x, z, length, width]: slabs along the plan's a
  landings: [[-22.3, 689.5, 6.0, 2.4], [-37.3, 701.0, 7.0, 2.3], [-30.4, 708.4, 5.4, 2.3], [-39.7, 711.3, 5.2, 2.3]],
};

const frameOf = (site) => localFrame(site.frame.ox, site.frame.oz, site.frame.deg);
/** Outline of the canal with its rim, world metres. */
export function canalRing(grow = 0.3) {
  const [[x0, z0], [x1, z1]] = COURT.canal.p, L = Math.hypot(x1 - x0, z1 - z0), u = [(x1 - x0) / L, (z1 - z0) / L], w = COURT.canal.w + grow;
  return [[-grow, -w], [L + grow, -w], [L + grow, w], [-grow, w]].map(([s, t]) => [x0 + u[0] * s - u[1] * t, z0 + u[1] * s + u[0] * t]);
}

export function buildCourt(kit, site, near, ground) {
  const LF = frameOf(site), T = COURT;

  // ---- slabs: every slab a face of its own a finger's breadth apart, over a darker bed; they lie on the ground of the game
  // One shade for a slab: its corners follow the ground and may be a little twisted, the two halves showed as triangles.
  const slab = (p, q, r, t, col) => {
    const [a, b, c] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], [d, e, f] = [t[0] - q[0], t[1] - q[1], t[2] - q[2]], n = [b * f - c * e, c * d - a * f, a * e - b * d], up = n[1] < 0 ? n.map((v) => -v) : n;
    kit.tri('granite', p, q, r, col, [0, 1, 0], [up, up, up]); kit.tri('granite', p, r, t, col, [0, 1, 0], [up, up, up]);
  };
  const paved = ([a0, b0, a1, b1], sa, sb, tone, seed, level = 0) => {
    const V = (a, b, up) => { const [x, z] = LF.W(a, b); return [x, Math.max(level, ground(x, z)) + up, z]; };
    const na = Math.max(1, Math.round((a1 - a0) / sa)), nb = Math.max(1, Math.round((b1 - b0) / sb)), da = (a1 - a0) / na, db = (b1 - b0) / nb, g = near ? 0.012 : 0;
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
      // a slab is flat, the 2 m ground under it may have a fold: it lies as high as that needs
      const a = a0 + i * da, b = b0 + j * db, [p, r, t, v] = [[a, b], [a + da, b], [a + da, b + db], [a, b + db]].map((c) => V(...c, 0)[1]);
      let lift = 0; if (near) for (let m = 0; m <= 4; m++) for (let n = 0; n <= 4; n++) { const f = m / 4, g = n / 4, own = f > g ? p + (r - p) * f + (t - r) * g : p + (t - v) * f + (v - p) * g; lift = Math.max(lift, V(a + f * da, b + g * db, 0)[1] - own); }
      lift = Math.min(lift, 0.08);
      const q = (d, up) => [V(a + d, b + d, up + lift), V(a + da - d, b + d, up + lift), V(a + da - d, b + db - d, up + lift), V(a + d, b + db - d, up + lift)];
      if (near) slab(...q(0, 0.008), C.joint);
      slab(...q(g, 0.02), mix(tone, C.joint, 0.16 * rnd(i, j, seed)));
    }
  };
  const s = near ? 1.8 : 9;
  kit.uvConst = [0.3, 0.3]; // fine even grain: from a saddle it is one tone, slab by slab a little different
  T.slabs.forEach((r, i) => paved(r, s, s * 0.8, C.slab, i));
  T.flame.slabs.forEach((r, i) => paved(r, near ? 2.4 : 9, near ? 2.4 : 9, C.court, 41 + i, T.flame.y));
  for (const [x, z, l, w] of T.landings) { const [a, b] = LF.L(x, z); paved([a - l / 2, b - w / 2, a + l / 2, b + w / 2], s, s, C.slab, 50 + Math.round(a)); }

  kit.uvConst = null;

  // ---- pools: a black rim flush with the slabs, dark water, low jets, black steps at the front
  const flatBox = (a0, b0, a1, b1, y0, y1, mat, col) => kit.frame(LF.W(a0, b1), LF.W(a1, b1), LF.D(0, 1), 0).box(mat, 0, a1 - a0, y0, y1, -(b1 - b0), 0, col, true, false);
  for (const [a0, b0, a1, b1, jets] of T.pools) {
    const long = jets.length > 0, e = long ? T.cascade[0] : b1, [x, z] = LF.W((a0 + a1) / 2, (b0 + e) / 2), y = ground(x, z), r = 0.16;
    if (near) for (const [p, q, u, v] of [[a0, b0, a0 + r, e], [a1 - r, b0, a1, e], [a0, b0, a1, b0 + r], [a0, e - r, a1, e]]) flatBox(p, q, u, v, y - 0.5, y + 0.07, 'granite', C.rim);
    kit.flat('glass', [[a0 + r, b0 + r], [a1 - r, b0 + r], [a1 - r, e - r], [a0 + r, e - r]].map(([a, b]) => LF.W(a, b)), y + 0.045, C.water);
    if (long) {
      const [fx, fz] = LF.W((a0 + a1) / 2, b1 + 0.6), foot = ground(fx, fz), d = (b1 + 0.15 - e) / 3;
      for (let k = 0; k < 3; k++) flatBox(a0, e + k * d, a1, e + (k + 1) * d, foot - 0.4, y - (y - foot) * (k + 0.55) / 3.4, 'granite', C.rim);
    }
    if (near) for (const b of jets) { const [jx, jz] = LF.W((a0 + a1) / 2 + 0.15, b); kit.lathe('marble', jx, jz, [[0.16, y + 0.045], [0.07, y + 0.3], [0.045, y + 0.75], [0.001, y + 0.95]], 7, C.foam); }
  }

  for (const [a0, b0, a1, b1] of T.flame.walls) flatBox(a0, b0, a1, b1, T.flame.y - 1.3, T.flame.y + (a1 - a0 > 1 ? 0.06 : 0.75), 'granite', C.stone);

  // ---- the eight columns: drums with fine joints, a carved band between two rings under the top
  for (const [a, b, h] of T.columns) {
    const [x, z] = LF.W(a, b), y = ground(x, z), t = y + h, R = T.r, prof = [];
    if (near) {
      prof.push([R, y - 0.3]);
      for (const k of [1, 2]) { const j = y + k * (h - 0.8) / 3; prof.push([R, j - 0.025], [R - 0.014, j], [R, j + 0.025]); }
      prof.push([R, t - 0.72], [R + 0.035, t - 0.7], [R + 0.035, t - 0.6], [R, t - 0.58], [R, t - 0.24], [R + 0.035, t - 0.22], [R + 0.035, t - 0.12], [R, t - 0.1], [R, t], [0.001, t]);
    } else prof.push([R, y - 0.3], [R, t]);
    kit.lathe('marble', x, z, prof, near ? 12 : 5, C.column);
  }

  // ---- hedges, clipped: pieces of slightly different height and tone
  kit.uvScale = 4;
  T.hedges.forEach((h, n) => {
    for (let i = 0; i + 1 < h.p.length; i++) {
      const A = LF.W(...h.p[i]), B = LF.W(...h.p[i + 1]), L = Math.hypot(B[0] - A[0], B[1] - A[1]), m = near ? Math.max(1, Math.round(L / 1.1)) : Math.max(1, Math.round(L / 9));
      for (let k = 0; k < m; k++) {
        const P = (f) => [A[0] + (B[0] - A[0]) * f / m, A[1] + (B[1] - A[1]) * f / m], p = P(k), q = P(k + 1), r = rnd(n, k, 9), y = h.y ?? Math.min(ground(...p), ground(...q));
        kit.beam('rubble', p, q, h.w * (0.97 + 0.06 * r), y - (h.y ? 0 : 0.2), y + h.h * (0.97 + 0.05 * r), mix(C.hedge, C.hedge2, rnd(n, k, 5)), false);
      }
    }
  });
  kit.uvScale = 1;

  // ---- sails: a sheet between four masts, two corners high and two low, the edges drawn in
  kit.uvConst = [0.12, 0.12];
  for (const S of T.sails) {
    const N = near ? 7 : 3, at = (i, j) => {
      const u = i / N, v = j / N, W = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v], p = [0, 1, 2].map((c) => S.reduce((t, q, m) => t + q[c] * W[m], 0)), mid = [0, 1].map((c) => S.reduce((t, q) => t + q[c] / 4, 0));
      const pull = 0.34 * (4 * u * (1 - u) * (1 - 2 * v) ** 2 + 4 * v * (1 - v) * (1 - 2 * u) ** 2) * 0.5; // the middle of every edge comes in
      const a = p[0] + (mid[0] - p[0]) * pull, b = p[1] + (mid[1] - p[1]) * pull, [x, z] = LF.W(a, b);
      return [x, T.terrace + p[2], z];
    };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) kit.quad('marble', at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), C.sail, [0, 1, 0]);
    if (near) for (const [a, b, h] of S) { const [x, z] = LF.W(a, b); kit.lathe('metal', x, z, [[0.06, T.terrace], [0.05, T.terrace + h + 0.25], [0.001, T.terrace + h + 0.25]], 6, C.mast); }
  }

  // ---- the canal: a long narrow basin in pale slabs, and the parasols of the kiosk at its upper end
  {
    const ring = canalRing;
    const [A, B] = T.canal.p, n = near ? 13 : 3;
    const u = [B[0] - A[0], B[1] - A[1]], L = Math.hypot(...u), v = [-u[1] / L, u[0] / L], lie = T.canal.rim + 0.045, at = (f, d, y = lie) => [A[0] + u[0] * f / n + v[0] * d, y, A[1] + u[1] * f / n + v[1] * d];
    for (let k = 0; k < n; k++) for (const [p, q] of T.canal.beside) slab(at(k, p), at(k + 0.994, p), at(k + 0.994, q), at(k, q), mix(C.slab, C.joint, 0.14 * rnd(k, p, 3))); // level slabs on both sides (laser), clear of the path drawn under them
    // (the wall towards the lake: yard-canal in pipeline/walls/yards.json; the ground is cut along it)
    const { rim, water } = T.canal, o = ring(0.22), i = ring(0), top = rim + 0.055;
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4, out = [o[k][0] + o[m][0] - i[k][0] - i[m][0], 0, o[k][1] + o[m][1] - i[k][1] - i[m][1]];
      kit.quad('granite', [o[k][0], top, o[k][1]], [o[m][0], top, o[m][1]], [i[m][0], top, i[m][1]], [i[k][0], top, i[k][1]], C.stone, [0, 1, 0]);
      kit.quad('granite', [o[k][0], rim - 0.5, o[k][1]], [o[m][0], rim - 0.5, o[m][1]], [o[m][0], top, o[m][1]], [o[k][0], top, o[k][1]], C.stone, out);
      kit.quad('granite', [i[k][0], water - 0.05, i[k][1]], [i[m][0], water - 0.05, i[m][1]], [i[m][0], top, i[m][1]], [i[k][0], top, i[k][1]], C.basin, out.map((v) => -v));
    }
    if (!near) kit.quad('glass', ...i.map(([x, z]) => [x, water - 0.03, z]), C.canal, [0, 1, 0]);   // (close by: the real water of the fountain below, shore/olympic.js)
    for (const [x, z, w] of T.parasols) {
      const g = ground(x, z), h = w / 2, [ca, sa] = [LF.c * h, LF.s * h], c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [x + p * ca - q * sa, g + 2.35, z + p * sa + q * ca]);
      for (let k = 0; k < 4; k++) { const p = c[k], q = c[(k + 1) % 4]; kit.tri('marble', p, q, [x, g + 2.95, z], C.sail, [p[0] + q[0] - 2 * x, 1, p[2] + q[2] - 2 * z]); if (near) kit.quad('marble', p, q, [q[0], g + 2.15, q[2]], [p[0], g + 2.15, p[2]], C.sail, [p[0] + q[0] - 2 * x, 0, p[2] + q[2] - 2 * z]); }
      if (near) kit.lathe('metal', x, z, [[0.035, g], [0.035, g + 2.9]], 6, C.pole);
    }
  }

  // ---- the high-jump bar: two blue stands on round feet, the lath between them
  if (near) {
    const [[ax, az], [bx, bz]] = T.bar.p, g = Math.max(ground(ax, az), ground(bx, bz));
    for (const [x, z] of T.bar.p) kit.lathe('metal', x, z, [[0.24, ground(x, z)], [0.2, ground(x, z) + 0.07], [0.028, ground(x, z) + 0.09], [0.024, g + T.bar.y + 0.12], [0.001, g + T.bar.y + 0.12]], 6, C.stand);
    kit.beam('marble', [ax, az], [bx, bz], 0.03, g + T.bar.y - 0.03, g + T.bar.y, C.lath, false);
  }
  kit.uvConst = null;

  // ---- the yews cut to domes, a plain dark body inside the leaves of the grass layer: they are there also where that ends (160 m)
  kit.uvScale = 4;
  for (const [x, z, a, , , h] of DOMES) if (near || a > 3) { const g = ground(x, z), r = a * (near ? 0.8 : 0.95); kit.lathe('rubble', x, z, [[r, g - 0.3], [r, g + h * 0.5], [r * 0.72, g + h * (near ? 0.78 : 0.86)], [0.001, g + h * (near ? 0.88 : 1)]], near ? 6 : 5, C.yew); }
  kit.uvScale = 1;
}

/** What stops a rider: columns, pools, hedges and yews on the ground, low walls, the canal, the poles of the parasols and of the bar. */
export function courtColliders(site, ground) {
  const LF = frameOf(site), T = COURT, out = [];
  const box = (id, a0, b0, a1, b1, up) => { const R = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([a, b]) => LF.W(a, b)), g = R.map((p) => ground(...p)); out.push({ id, ring: R.flat(), yMin: Math.min(...g) - 1, yMax: Math.max(...g) + up }); };
  T.columns.forEach(([a, b, h], i) => { const [x, z] = LF.W(a, b), g = ground(x, z); out.push({ id: `col${i}`, circle: [x, z, T.r + 0.05], yMin: g - 1, yMax: g + h }); });
  T.pools.forEach((p, i) => box(`pool${i}`, p[0], p[1], p[2], p[3], 0.5));
  T.hedges.filter((h) => !h.y).forEach((h, i) => { const [[a0, b0], [a1, b1]] = h.p, w = h.w / 2, along = Math.abs(a1 - a0) > Math.abs(b1 - b0); box(`hedge${i}`, a0 - (along ? 0 : w), b0 - (along ? w : 0), a1 + (along ? 0 : w), b1 + (along ? w : 0), h.h); });
  T.flame.walls.forEach((w, i) => box(`wall${i}`, ...w, 0.9));
  { const R = canalRing(0.22), g = R.map((p) => ground(...p)); out.push({ id: 'canal', ring: R.flat(), yMin: Math.min(...g) - 1, yMax: Math.max(...g) + 0.5 }); }
  T.parasols.forEach(([x, z], i) => { const g = ground(x, z), r = 0.08; out.push({ id: `parasol${i}`, ring: [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r], yMin: g - 0.5, yMax: g + 2.9 }); });
  T.bar.p.forEach(([x, z], i) => { const g = ground(x, z), r = 0.12; out.push({ id: `bar${i}`, ring: [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r], yMin: g - 0.5, yMax: g + 2.5 }); });
  for (const { id, ring, h } of greenRings()) { const g = []; for (let k = 0; k < ring.length; k += 2) g.push(ground(ring[k], ring[k + 1])); out.push({ id, ring, yMin: Math.min(...g) - 0.5, yMax: Math.max(...g) + h }); }
  return out;
}
