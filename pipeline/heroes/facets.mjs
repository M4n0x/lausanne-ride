// Planar wall facets of a LOD2 building (pipeline helper): vertical triangles grouped by plane, with a
// coverage mask in wall coordinates (u = metres along the wall, y = height).
const DEG = Math.PI / 180;

export function triNormal([a, b, c]) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const L = Math.hypot(...n);
  return L < 1e-9 ? null : { n: n.map((q) => q / L), area: L / 2 };
}

export function wallFacets(tris, { angTol = 2.5, offTol = 0.35, cell = 0.25 } = {}) {
  const groups = [];
  for (const t of tris) {
    const tn = triNormal(t.v);
    if (!tn || Math.abs(tn.n[1]) > 0.08) continue;
    const h = Math.hypot(tn.n[0], tn.n[2]);
    const nx = tn.n[0] / h, nz = tn.n[2] / h;
    const d = t.v[0][0] * nx + t.v[0][2] * nz;
    let g = groups.find((g) => g.nx * nx + g.nz * nz > Math.cos(angTol * DEG) && Math.abs(t.v[0][0] * g.nx + t.v[0][2] * g.nz - g.d) < offTol);
    if (!g) { g = { nx, nz, d, tris: [], area: 0 }; groups.push(g); }
    g.tris.push(t); g.area += tn.area;
  }
  for (const g of groups) {
    // re-fit normal/offset (area weighted), set up wall coordinates
    let sx = 0, sz = 0, sd = 0, sa = 0;
    for (const t of g.tris) { const tn = triNormal(t.v); const h = Math.hypot(tn.n[0], tn.n[2]); sx += tn.n[0] / h * tn.area; sz += tn.n[2] / h * tn.area; sa += tn.area; }
    const L = Math.hypot(sx, sz); g.nx = sx / L; g.nz = sz / L;
    for (const t of g.tris) for (const p of t.v) sd += p[0] * g.nx + p[2] * g.nz;
    g.d = sd / (g.tris.length * 3);
    g.tx = -g.nz; g.tz = g.nx; // tangent (u axis); outward normal × up
    let u0 = Infinity, u1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const t of g.tris) for (const p of t.v) {
      const u = p[0] * g.tx + p[2] * g.tz;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
    }
    Object.assign(g, { u0, u1, y0, y1 });
    // coverage raster
    const W = Math.max(1, Math.ceil((u1 - u0) / cell)), H = Math.max(1, Math.ceil((y1 - y0) / cell));
    const m = new Uint8Array(W * H);
    for (const t of g.tris) {
      const q = t.v.map((p) => [(p[0] * g.tx + p[2] * g.tz - u0) / cell, (p[1] - y0) / cell]);
      const minI = Math.max(0, Math.floor(Math.min(q[0][0], q[1][0], q[2][0]))), maxI = Math.min(W - 1, Math.ceil(Math.max(q[0][0], q[1][0], q[2][0])));
      const minJ = Math.max(0, Math.floor(Math.min(q[0][1], q[1][1], q[2][1]))), maxJ = Math.min(H - 1, Math.ceil(Math.max(q[0][1], q[1][1], q[2][1])));
      for (let j = minJ; j <= maxJ; j++) for (let i = minI; i <= maxI; i++) {
        const px = i + 0.5, py = j + 0.5;
        const s = (a, b) => (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
        const e0 = s(q[0], q[1]), e1 = s(q[1], q[2]), e2 = s(q[2], q[0]);
        if ((e0 >= -0.3 && e1 >= -0.3 && e2 >= -0.3) || (e0 <= 0.3 && e1 <= 0.3 && e2 <= 0.3)) m[j * W + i] = 1;
      }
    }
    g.mask = { W, H, cell, m };
    g.covered = (u, y) => {
      const i = Math.floor((u - u0) / cell), j = Math.floor((y - y0) / cell);
      return i >= 0 && j >= 0 && i < W && j < H && m[j * W + i] === 1;
    };
    g.rectCovered = (ua, ub, ya, yb, step = 0.25) => {
      for (let y = ya; y <= yb + 1e-6; y += step) for (let u = ua; u <= ub + 1e-6; u += step) if (!g.covered(u, y)) return false;
      return true;
    };
    g.point = (u, y, out = 0) => [g.tx * u + g.nx * (g.d + out), y, g.tz * u + g.nz * (g.d + out)];
    g.heading = Math.atan2(g.nx, -g.nz); // radians clockwise from north, of the outward normal
  }
  return groups.sort((a, b) => b.area - a.area);
}
