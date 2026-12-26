// Which way the walls face (wave 19). Lit, glazed and shadowed is only the front of a wall; from behind it is a dark face without windows. build.py turns
// each triangle by the outline of its house, but in a block put together from parts the outline does not tell: a quarter of all fronts in some views, and one
// of the two halves of 5,900 walls (dark triangles across the fronts of 1,150 houses), were seen from behind. Here the whole city decides: a wall faces the
// side where the roofs are lower or missing. The triangles of one plane that share an edge turn together.
const CELL = 4;                                  // m: grid of the faces that cover something
const FAR = [[0.3, 1], [1.2, 0.7], [2.5, 0.4]];  // m from the wall (past eaves and thin parts), and how much that place counts
const LEVEL = 0.15;                              // m: roofs this close in height are as high as each other
const LINING = (f) => (f & 1) === 1 && (f & 4096) === 0;   // walls and ceiling of a passage: they were set the right way (build.py F_LINING)

/** Turns the triangles in `idx` of every mesh ({ pos: x, y, z, u; col: r, g, b, kind << 6 | seed; ext; idx }) → { turned, m2 } */
export function outward(meshes) {
  const grid = new Map(), cover = [], walls = [], key = (i, j) => i * 100003 + j;
  meshes.forEach(({ pos, col, ext, idx }, m) => {
    for (let o = 0; o < idx.length; o += 3) {
      const a = 4 * idx[o], b = 4 * idx[o + 1], c = 4 * idx[o + 2];
      const ax = pos[a], ay = pos[a + 1], az = pos[a + 2], bx = pos[b], by = pos[b + 1], bz = pos[b + 2], cx = pos[c], cy = pos[c + 1], cz = pos[c + 2];
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) continue;
      nx /= l; ny /= l; nz /= l;
      if (Math.abs(ny) > 0.05) {
        const D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz), n = cover.length;
        if (Math.abs(D) > 1e-6) {
          cover.push([(bz - cz) / D, (cx - bx) / D, (cz - az) / D, (ax - cx) / D, cx, cz, ay - cy, by - cy, cy]);
          for (let i = Math.floor(Math.min(ax, bx, cx) / CELL); i <= Math.floor(Math.max(ax, bx, cx) / CELL); i++) for (let j = Math.floor(Math.min(az, bz, cz) / CELL); j <= Math.floor(Math.max(az, bz, cz) / CELL); j++) { const k = key(i, j), q = grid.get(k); if (q) q.push(n); else grid.set(k, [n]); }
        }
      }
      const roof = col[a + 3] >> 6 === 0;
      if (roof ? Math.abs(ny) > 0.05 : Math.abs(ny) >= 0.7 || LINING(ext[a + 1])) continue;
      walls.push({ m, o, n: [nx, ny, nz], A: l / 2, P: [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] });
    }
  });
  const top = (x, z) => {
    let y = -1000;
    for (const n of grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
      const q = cover[n], dx = x - q[4], dz = z - q[5], u = q[0] * dx + q[1] * dz, w = q[2] * dx + q[3] * dz;
      if (u > -0.001 && w > -0.001 && u + w < 1.001) y = Math.max(y, u * q[6] + w * q[7] + q[8]);
    }
    return y;
  };
  const edges = new Map();
  walls.forEach((t, i) => {
    const [a, b, c] = t.P, l = Math.hypot(t.n[0], t.n[2]), dx = t.n[0] / l, dz = t.n[2] / l, mx = (a[0] + b[0] + c[0]) / 3, mz = (a[2] + b[2] + c[2]) / 3;
    let s = 0;
    for (const [x, z] of [[mx, mz], ...t.P.map((p) => [mx + 0.6 * (p[0] - mx), mz + 0.6 * (p[2] - mz)])]) for (const [d, w] of FAR) {
      const h = top(x + d * dx, z + d * dz) - top(x - d * dx, z - d * dz);
      if (Math.abs(h) > LEVEL) s += w * Math.sign(h);
    }
    t.s = (s / 8.4) * t.A;                                  // + it faces the higher side: the wrong way
    const k = t.P.map((p) => p.map((v) => Math.round(v * 50)).join());
    for (let e = 0; e < 3; e++) { const p = k[e], q = k[(e + 1) % 3]; if (p === q) continue; const n = p < q ? `${p}|${q}` : `${q}|${p}`, r = edges.get(n); if (r) r.push(i); else edges.set(n, [i]); }
  });
  const near = walls.map(() => []);
  for (const r of edges.values()) for (let x = 1; x < r.length; x++) for (let y = 0; y < x; y++) {
    const i = r[x], j = r[y], p = walls[i].n, q = walls[j].n, c = p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    if (i !== j && Math.abs(c) > 0.999) { near[i].push([j, Math.sign(c)]); near[j].push([i, Math.sign(c)]); }
  }
  const turn = new Int8Array(walls.length), stats = { turned: 0, m2: 0 };
  for (let i = 0; i < walls.length; i++) {
    if (turn[i]) continue;
    const group = [i]; turn[i] = 1;
    for (let k = 0; k < group.length; k++) for (const [j, r] of near[group[k]]) if (!turn[j]) { turn[j] = turn[group[k]] * r; group.push(j); }
    let s = 0, A = 0, most = 0;
    for (const j of group) { s += turn[j] * walls[j].s; A += walls[j].A; most += turn[j] * walls[j].A; }
    const wrong = Math.abs(s) > 0.1 * A ? (s > 0 ? 1 : -1) : most >= 0 ? -1 : 1;      // (nothing tells: as most of it is)
    for (const j of group) if (turn[j] === wrong) { const { m, o, A: a } = walls[j], { idx } = meshes[m], v = idx[o + 1]; idx[o + 1] = idx[o + 2]; idx[o + 2] = v; stats.turned++; stats.m2 += a; }
  }
  stats.m2 = Math.round(stats.m2);
  return stats;
}
