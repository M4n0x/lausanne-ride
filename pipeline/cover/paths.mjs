// Ways to the house doors (w19): where a street door (details.bin.gz) opens on to grass, a bed or earth, a paved path 1.5 m wide leads from its step to the
// next paved ground: straight ahead when that is at most 8 m away, else the shortest way round, at most 25 m, in two or three straight pieces.
// Pieces for drawOver (drawn.mjs), laid by install.mjs, so that grass, blades and bushes keep off by themselves. Never through a house, a wall,
// a trunk or a hedge (last run of those steps), nor up a bank: then there is no path. Doors of one front share one.
export const HALF = 0.75, NARROW = 0.5, STRAIGHT = 8, REACH = 25;
const W = 5000, H = 6000, SOFT = [0, 1, 1, 0, 1, 0, 0], TINT = [[150, 147, 140], [158, 152, 142], [140, 138, 134]];
const ci = (x) => Math.floor((x + 1250) * 2), cj = (z) => Math.floor((z + 1500) * 2), cx = (i) => (i + 0.5) / 2 - 1250, cz = (j) => (j + 0.5) / 2 - 1500;

/** Cells within r of the segment a-b set to v. */
function stamp(grid, ax, az, bx, bz, r, v) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  for (let j = Math.max(0, cj(Math.min(az, bz) - r)); j <= Math.min(H - 1, cj(Math.max(az, bz) + r)); j++) for (let i = Math.max(0, ci(Math.min(ax, bx) - r)); i <= Math.min(W - 1, ci(Math.max(ax, bx) + r)); i++) {
    const x = cx(i), z = cz(j), t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) <= r) grid[j * W + i] = v;
  }
}

/** The outline of a band of width 2 HALF along a line of points. */
export function band(P, half = HALF) {
  const side = (s) => P.map(([x, z], k) => {
    const n = [k > 0 && [P[k - 1], P[k]], k + 1 < P.length && [P[k], P[k + 1]]].filter(Boolean).map(([a, b]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    const m = n.length > 1 ? [n[0][0] + n[1][0], n[0][1] + n[1][1]] : n[0], q = Math.min(1.6, 1 / Math.max(0.3, (m[0] * n[0][0] + m[1] * n[0][1]) / Math.hypot(...m))) * half / Math.hypot(...m);
    return [x + m[0] * q * s, z + m[1] * q * s];
  });
  return [...side(1), ...side(-1).reverse()].map((p) => p.map((v) => Math.round(v * 100) / 100));
}

/**
 * doors [{ x, z, h, b }]; cells: class of every half metre; houses: 1 in a house; blocks [[ax, az, bx, bz, r]]: what stands in the way;
 * ways [[x, z] …]: points on streets; height(x, z). Returns { paths: [{ door, p: [[x, z] …], length, half }], none: [door …], soft }.
 */
export function doorPaths({ doors, cells, houses, blocks, ways, height }) {
  // paved ground that leads somewhere: a patch with a street in it, or of 50 m2 and more
  const goal = new Uint8Array(W * H), seen = new Uint8Array(W * H), hard = (c) => !houses[c] && !SOFT[cells[c]], queue = new Int32Array(W * H);
  const flood = (c0) => {
    let n = 0, e = 0; queue[e++] = c0; seen[c0] = 1;
    while (n < e) { const c = queue[n++], i = c % W; for (const d of [i && -1, i < W - 1 && 1, -W, W]) { const q = c + d; if (d && q >= 0 && q < W * H && !seen[q] && hard(q)) { seen[q] = 1; queue[e++] = q; } } }
    return e;
  };
  for (const [x, z] of ways) { const i = ci(x), j = cj(z), c = j * W + i; if (i < 0 || j < 0 || i >= W || j >= H || seen[c] || !hard(c)) continue; const n = flood(c); for (let k = 0; k < n; k++) goal[queue[k]] = 1; }
  for (let c = 0; c < W * H; c++) if (!seen[c] && hard(c)) { const n = flood(c); if (n >= 200) for (let k = 0; k < n; k++) goal[queue[k]] = 1; }
  const solid = new Uint8Array(W * H), wide = new Uint8Array(W * H);        // what stands there; and near it: 1 too near for a path of 1.5 m, 2 for one of 1 m
  for (const [ax, az, bx, bz, r] of blocks) { stamp(solid, ax, az, bx, bz, r + 0.2, 1); stamp(wide, ax, az, bx, bz, r + 1.1, 1); }
  for (const [ax, az, bx, bz, r] of blocks) stamp(wide, ax, az, bx, bz, r + 0.8, 2);
  for (let c = 0; c < W * H; c++) if (houses[c]) { solid[c] = 1; wide[c] = 1; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const q = c + j * W + i; if (q >= 0 && q < W * H) wide[q] = Math.max(wide[q], Math.abs(i) + Math.abs(j) < 2 ? 2 : 1); } }
  const at = (grid, x, z) => { const i = ci(x), j = cj(z); return i < 0 || j < 0 || i >= W || j >= H ? 0 : grid[j * W + i]; };
  const soft = (x, z) => SOFT[at(cells, x, z)] && !at(goal, x, z);
  const steep = (ax, az, bx, bz) => { const l = Math.hypot(bx - ax, bz - az); return l > 0 && Math.abs(height(bx, bz) - height(ax, az)) / l > 0.45; };
  /** May a path go straight from a to b? Both edges and the middle clear, no bank. `from`: metres at its start beside the house itself. */
  const clear = (a, b, from = 0, e = EDGE) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    for (let d = from; d <= l + 0.01; d += 0.25) {
      const x = a[0] + ux * d, z = a[1] + uz * d;
      for (const s of [-e, -e / 2, 0, e / 2, e]) if (at(solid, x - uz * s, z + ux * s)) return false;
      if (d >= 1 && steep(x - ux, z - uz, x, z)) return false;
    }
    return true;
  };
  const EDGE = 0.7;
  const todo = [], out = { paths: [], none: [], why: {}, soft: 0 };
  doors.forEach((d, k) => {
    const n = [Math.sin(d.h), -Math.cos(d.h)], P = (m) => [d.x + n[0] * m, d.z + n[1] * m];
    if (!soft(...P(0.75)) && !soft(...P(1.25))) return;
    out.soft++;
    let m = 0.75; while (m <= STRAIGHT && !at(goal, ...P(m))) m += 0.25;
    todo.push({ k, d, n, P, m });
  });
  todo.sort((a, b) => a.m - b.m || a.k - b.k);
  const dist = new Float32Array(W * H), from = new Int32Array(W * H), mark = new Int32Array(W * H);
  let run = 0, why = '';
  const around = (t, near) => {                                // Dijkstra from the step of the door, 8 neighbours
    run++;
    const s = t.P(1.25), c0 = cj(s[1]) * W + ci(s[0]), R = (REACH - 1.25) * 2, i0 = c0 % W, j0 = (c0 - i0) / W, buckets = [[c0]];
    if (at(solid, ...s)) { why = 'blocked at the door'; return null; }
    dist[c0] = 0; from[c0] = -1; mark[c0] = run;
    for (let b = 0; b < buckets.length; b++) for (const c of buckets[b] ?? []) {
      if (Math.floor(dist[c]) !== b) continue;
      if (goal[c]) { const P = []; for (let q = c; q >= 0; q = from[q]) P.push([cx(q % W), cz(Math.floor(q / W))]); return P.reverse(); }
      const i = c % W, j = (c - i) / W;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = i + di, e = j + dj, q = e * W + a;
        if (!di && !dj || a < 0 || e < 0 || a >= W || e >= H || solid[q] || wide[q] >= near && Math.hypot(a - i0, e - j0) > 3) continue;
        const l = Math.hypot(di, dj), nd = dist[c] + l;
        if (nd > R || mark[q] === run && nd >= dist[q] - 1e-4) continue;
        if (Math.abs(height(cx(a), cz(e)) - height(cx(i), cz(j))) > 0.225 * l) continue;
        dist[q] = nd; from[q] = c; mark[q] = run; (buckets[Math.floor(nd)] ??= []).push(q);
      }
    }
    return null;
  };
  for (const t of todo) {
    let line = null; why = 'nothing paved within reach';
    let m = 0.75; while (m <= STRAIGHT && !at(goal, ...t.P(m))) m += 0.25;
    let edge = EDGE;
    if (m <= STRAIGHT) for (const e of [EDGE, 0.4]) if (!line && clear(t.P(0.5), t.P(m), 0.25, e)) { line = [t.P(0), t.P(m + 0.3)]; edge = e; }
    for (const e of line ? [] : [EDGE, 0.4]) {            // in a narrow place a path of 1 m
      if (line) break;
      edge = e;
      const P = around(t, e === EDGE ? 1 : 2);
      if (P) { why = 'too many turns';                                          // as few straight pieces as go, at most three
        line = [t.P(0), t.P(1.25)];
        for (let a = 0; a < P.length - 1 && line && line.length < 6;) {
          let b = P.length - 1;
          while (b > a && !clear(a ? P[a] : line[1], P[b], a ? 0 : 0.25, e)) b--;
          if (b === a) line = null; else { line.push(P[b]); a = b; }
        }
        if (line && line.at(-1) !== P.at(-1)) line = null;
        if (line) {
          if (clear(line[0], line[2], 0.75, e) && line.length > 3) line.splice(1, 1);
          const [a, b] = line.slice(-2), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          line[line.length - 1] = [b[0] + (b[0] - a[0]) / l * 0.4, b[1] + (b[1] - a[1]) / l * 0.4];
          if (line.length > 5) line = null;
        }
      }
    }
    if (!line) { out.none.push(t.k); out.why[why] = (out.why[why] ?? 0) + 1; continue; }
    let length = 0;
    for (let i = 1; i < line.length; i++) { length += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]); stamp(goal, ...line[i - 1], ...line[i], 0.5, 1); }
    for (let c = 0, j = cj(Math.min(...line.map((q) => q[1])) - 1), j1 = cj(Math.max(...line.map((q) => q[1])) + 1); j <= j1; j++) for (let i = ci(Math.min(...line.map((q) => q[0])) - 1); i <= ci(Math.max(...line.map((q) => q[0])) + 1); i++) if (houses[(c = j * W + i)]) goal[c] = 0;
    out.paths.push({ door: t.k, p: line.map((q) => q.map((v) => Math.round(v * 100) / 100)), length, half: edge === EDGE ? HALF : NARROW });
  }
  return out;
}

/** The paths as pieces of the ground cover: slabs or fine concrete, one tint per house. */
export const pathPieces = (paths, doors) => paths.map(({ door, p, half }) => ({ k: 'paving', rgb: TINT[doors[door].b % TINT.length], p: band(p, half) }));
