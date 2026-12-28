// Walls that lie in the same place (wave 17). swissBUILDINGS3D puts a block together from parts, and where two parts stand on one
// line each brings its own wall: 14,800 m² of walls were there twice, facing the same way. Where the two look different (windows
// here, a plain wall there) they fought for every pixel. Of two such walls the one with windows stays, else the larger one, and
// the other is cut off along its edge.
const TOL = 0.05;      // m: two walls this close are in the same place (0.02 left 5,300 m2 more of them: two halves of one wall, a few cm apart at one end, w19)
const UNDER = 0.01;    // m: the cut wall reaches this far under the other, so no crack opens between them

const area = (P) => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += P[j][0] * P[i][1] - P[i][0] * P[j][1]; return s / 2; };

/** Convex polygon S (counter-clockwise) without the triangle C: the pieces that are left, or null when the two do not overlap. */
export function subtract(S, C) {
  const out = [];
  let rest = S;
  for (let e = 0; e < 3; e++) {
    const p = C[e], q = C[(e + 1) % 3], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
    const side = rest.map((v) => (dx * (v[1] - p[1]) - dy * (v[0] - p[0])) / l - UNDER), a = [], b = [];
    for (let i = 0; i < rest.length; i++) {
      const j = (i + 1) % rest.length;
      (side[i] >= 0 ? a : b).push(rest[i]);
      if ((side[i] >= 0) !== (side[j] >= 0)) {
        const t = side[i] / (side[i] - side[j]), m = [rest[i][0] + (rest[j][0] - rest[i][0]) * t, rest[i][1] + (rest[j][1] - rest[i][1]) * t];
        a.push(m); b.push(m);
      }
    }
    if (a.length < 3 || area(a) < 0.01) return null;
    if (b.length >= 3 && area(b) > 0.004) out.push(b);
    rest = a;
  }
  return out;
}

/** Does the convex piece S lie on the triangles K altogether? (the shrunk triangles leave strips along their own edges) */
function covered(S, K) {
  const inside = (x, y) => K.some(([C, B]) => x > B[0] - 0.003 && x < B[2] + 0.003 && y > B[1] - 0.003 && y < B[3] + 0.003 && C.every((a, i) => {
    const b = C[(i + 1) % 3], dx = b[0] - a[0], dy = b[1] - a[1];
    return dx * (y - a[1]) - dy * (x - a[0]) >= -0.003 * Math.hypot(dx, dy);
  }));
  for (let k = 1; k + 1 < S.length; k++) {      // a point every 30 cm, edges included
    const [p, q, r] = [S[0], S[k], S[k + 1]], n = Math.max(2, Math.ceil(Math.max(Math.hypot(q[0] - p[0], q[1] - p[1]), Math.hypot(r[0] - p[0], r[1] - p[1]), Math.hypot(r[0] - q[0], r[1] - q[1])) / 0.3));
    for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) if (!inside(p[0] + ((q[0] - p[0]) * i + (r[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * i + (r[1] - p[1]) * j) / n)) return false;
  }
  return true;
}

/** The chunk { pos, col, ext (4 values per vertex), idx, bld: [[id, triStart, triCount]] } without doubled walls, and what was done. */
export function undouble(c) {
  const { pos, col, ext, idx } = c, stats = { dropped: 0, cut: 0, pieces: 0, m2: 0 };
  const P = Array.from(pos), C = Array.from(col), X = Array.from(ext), I = [], bld = [];
  for (const [id, s, n] of c.bld) {
    const planes = [], start = I.length / 3;
    const gone = new Map();   // triangle -> the pieces it leaves
    for (let t = s; t < s + n; t++) {
      const [i, j, k] = [idx[3 * t], idx[3 * t + 1], idx[3 * t + 2]].map((v) => 4 * v);
      if (col[i + 3] >> 6 < 1 || (ext[i + 1] & 6144) === 2048) continue;
      const ux = pos[j] - pos[i], uy = pos[j + 1] - pos[i + 1], uz = pos[j + 2] - pos[i + 2], vx = pos[k] - pos[i], vy = pos[k + 1] - pos[i + 1], vz = pos[k + 2] - pos[i + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 0.004 || Math.abs(ny) > 0.05 * l) continue;
      const h = Math.hypot(nx, nz); nx /= h; nz /= h;
      const lies = (q) => q.nx * nx + q.nz * nz > 0.9995 && [i, j, k].every((v) => Math.abs((pos[v] - q.x) * q.nx + (pos[v + 2] - q.z) * q.nz) < TOL);
      let q = planes.find(lies);
      if (!q) {
        q = { nx, nz, x: pos[i], z: pos[i + 2], faces: new Map() };
        if (!lies(q)) continue;      // it leans
        planes.push(q);
      }
      const poly = [i, j, k].map((v) => [(pos[v] - q.x) * q.nz - (pos[v + 2] - q.z) * q.nx, pos[v + 1]]);   // counter-clockwise from outside
      const key = `${ext[i + 1]},${ext[i + 2]},${ext[i + 3]},${col[i]},${col[i + 1]},${col[i + 2]},${col[i + 3]}`;
      let f = q.faces.get(key);
      if (!f) q.faces.set(key, f = { win: (col[i + 3] >> 6) === 1 && ext[i + 1] & 4096 && ext[i + 1] & 1023 ? 1 : 0, m2: 0, tris: [] });
      f.m2 += l / 2; f.tris.push({ t, poly });
    }
    for (const q of planes) {
      const kept = [], box = (S) => [Math.min(...S.map((v) => v[0])), Math.min(...S.map((v) => v[1])), Math.max(...S.map((v) => v[0])), Math.max(...S.map((v) => v[1]))];
      for (const f of [...q.faces.values()].sort((a, b) => b.win - a.win || b.m2 - a.m2)) for (const { t, poly } of f.tris) {
        if (area(poly) <= 0) continue;
        let left = [poly], hit = false;
        const B = box(poly);
        for (const [K, kb] of kept) {
          if (kb[0] >= B[2] || kb[2] <= B[0] || kb[1] >= B[3] || kb[3] <= B[1]) continue;
          const next = [];
          for (const S of left) { const r = subtract(S, K); if (r) { hit = true; next.push(...r); } else next.push(S); }
          left = next;
          if (!left.length) break;
        }
        if (hit) left = left.filter((S) => !covered(S, kept));
        if (hit) { gone.set(t, { left, poly }); stats.m2 += area(poly) - left.reduce((a, S) => a + area(S), 0); }
        if (!hit) kept.push([poly, B]); else for (const S of left) for (let k = 1; k + 1 < S.length; k++) { const T = [S[0], S[k], S[k + 1]]; if (area(T) > 1e-4) kept.push([T, box(T)]); }
      }
    }
    for (let t = s; t < s + n; t++) {
      const g = gone.get(t), v = [idx[3 * t], idx[3 * t + 1], idx[3 * t + 2]];
      if (!g) { I.push(...v); continue; }
      if (!g.left.length) { stats.dropped++; continue; }
      stats.cut++;
      const [a, b, d] = g.poly, det = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
      for (const S of g.left) {
        const at = S.map((p) => {
          const w1 = ((p[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (p[1] - a[1])) / det, w2 = ((b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1])) / det, w0 = 1 - w1 - w2;
          for (let k = 0; k < 3; k++) if ([w0, w1, w2][k] > 0.9999) return v[k];
          const mix = (A, k) => w0 * A[4 * v[0] + k] + w1 * A[4 * v[1] + k] + w2 * A[4 * v[2] + k], o = P.length / 4;
          P.push(mix(pos, 0), mix(pos, 1), mix(pos, 2), mix(pos, 3));
          for (let k = 0; k < 4; k++) C.push(col[4 * v[0] + k]);
          X.push(Math.max(0, Math.round(mix(ext, 0))), ext[4 * v[0] + 1], ext[4 * v[0] + 2], ext[4 * v[0] + 3]);
          return o;
        });
        for (let k = 1; k + 1 < at.length; k++) { I.push(at[0], at[k], at[k + 1]); stats.pieces++; }
      }
    }
    if (I.length / 3 > start) bld.push([id, start, I.length / 3 - start]);
  }
  return { pos: Float32Array.from(P), col: Uint8Array.from(C), ext: Uint16Array.from(X), idx: Uint32Array.from(I), bld, verts: P.length / 4, stats };
}
