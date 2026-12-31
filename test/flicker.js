// For the tests: faces of a model that lie in one plane, one over the other, and differ in colour or material. On the screen they flicker and show through each other in triangles and stripes.
//   flicker(parts, { eps, min, ground }) → [{ area, at: [x, y, z], parts: [name, name] }], one entry per spot of about 2 m where that can be seen; what lies inside walls, between two solids or under
//   the ground (a height) does not count.
// parts: { name: { pos, col, idx, ni, jt? } } (three numbers per corner, triangles in idx, their front where the corners run against the clock).

const CELL = 1, hash = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + (c + 512), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const DIRS = Array.from({ length: 40 }, (_, i) => { const y = 1 - (2 * i + 1) / 40, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [r * Math.cos(a), y, r * Math.sin(a)]; });

function triangles(parts) {
  const T = [];
  for (const [name, p] of Object.entries(parts)) for (let q = 0; q < p.ni; q += 3) {
    const I = [p.idx[q], p.idx[q + 1], p.idx[q + 2]], P = I.map((j) => [p.pos[3 * j], p.pos[3 * j + 1], p.pos[3 * j + 2]]), [ux, uy, uz] = [0, 1, 2].map((k) => P[1][k] - P[0][k]), [vx, vy, vz] = [0, 1, 2].map((k) => P[2][k] - P[0][k]);
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n); if (l < 2e-4) continue; for (let k = 0; k < 3; k++) n[k] /= l;
    const lo = [0, 1, 2].map((k) => Math.min(P[0][k], P[1][k], P[2][k])), hi = [0, 1, 2].map((k) => Math.max(P[0][k], P[1][k], P[2][k])), c = [0, 1, 2].map((k) => (p.col[3 * I[0] + k] + p.col[3 * I[1] + k] + p.col[3 * I[2] + k]) / 3);
    T.push({ name, P, n, d: dot(n, P[0]), big: Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2, lo, hi, c, jt: p.jt?.[I[0]] ?? 0 });
  }
  return T;
}
/** All triangles by the cells of a metre that they pass through. */
function grid(T) {
  const H = new Map();
  for (const t of T) {
    const lo = t.lo.map((x) => Math.floor((x - 1e-3) / CELL)), hi = t.hi.map((x) => Math.floor((x + 1e-3) / CELL)), near = (CELL / 2) * (Math.abs(t.n[0]) + Math.abs(t.n[1]) + Math.abs(t.n[2])) + 2e-3;
    for (let a = lo[0]; a <= hi[0]; a++) for (let b = lo[1]; b <= hi[1]; b++) for (let c = lo[2]; c <= hi[2]; c++) { if (Math.abs(t.n[0] * (a + 0.5) * CELL + t.n[1] * (b + 0.5) * CELL + t.n[2] * (c + 0.5) * CELL - t.d) > near) continue; const k = hash(a, b, c), L = H.get(k); if (L) L.push(t); else H.set(k, [t]); }
  }
  return H;
}
/** Corners of the common part of two triangles, seen along axis `big`. */
function common(t, o) {
  const [x, y] = t.big === 0 ? [1, 2] : t.big === 1 ? [0, 2] : [0, 1], Q = o.P; let O = t.P.map((p) => [p[x], p[y]]); const s = Math.sign((Q[1][x] - Q[0][x]) * (Q[2][y] - Q[0][y]) - (Q[1][y] - Q[0][y]) * (Q[2][x] - Q[0][x])) || 1;
  for (let i = 0; i < 3 && O.length; i++) {
    const a = Q[i], b = Q[(i + 1) % 3], f = (p) => s * ((b[x] - a[x]) * (p[1] - a[y]) - (b[y] - a[y]) * (p[0] - a[x])), N = [];
    for (let j = 0; j < O.length; j++) { const p = O[j], q = O[(j + 1) % O.length], u = f(p), v = f(q); if (u >= 0) N.push(p); if ((u > 0 && v < 0) || (u < 0 && v > 0)) { const w = u / (u - v); N.push([p[0] + (q[0] - p[0]) * w, p[1] + (q[1] - p[1]) * w]); } }
    O = N;
  }
  let A = 0; for (let j = 0; j < O.length; j++) { const p = O[j], q = O[(j + 1) % O.length]; A += p[0] * q[1] - p[1] * q[0]; }
  return { area: Math.abs(A) / 2 / Math.abs(t.n[t.big]), at: O.map(([p, q]) => { const r = []; r[x] = p; r[y] = q; r[t.big] = (t.d - t.n[x] * p - t.n[y] * q) / t.n[t.big]; return r; }) };
}
/** What a ray from o along d meets first within 45 m: −1 the back of a face (one stands inside something), 0 a front so near that it says nothing (a joint between solids), 1 a front farther off or nothing. */
const caster = (H) => (o, d) => {
  const at = o.map((x) => Math.floor(x / CELL)), next = o.map((x, k) => (d[k] ? ((at[k] + (d[k] > 0 ? 1 : 0)) * CELL - x) / d[k] : Infinity)), by = d.map((x) => (x ? CELL / Math.abs(x) : Infinity)); let best = 45, face = 1;
  for (;;) {
    for (const t of H.get(hash(...at)) ?? []) {
      const w = dot(t.n, d); if (Math.abs(w) < 1e-6) continue; const l = (t.d - dot(t.n, o)) / w; if (l < 1e-4 || l >= best) continue;
      const [x, y] = t.big === 0 ? [1, 2] : t.big === 1 ? [0, 2] : [0, 1], hx = o[x] + d[x] * l, hy = o[y] + d[y] * l; let pos = 0, neg = 0; for (let i = 0; i < 3; i++) { const A = t.P[i], B = t.P[(i + 1) % 3], q = (B[x] - A[x]) * (hy - A[y]) - (B[y] - A[y]) * (hx - A[x]); if (q > 0) pos++; else if (q < 0) neg++; } if (!pos || !neg) { best = l; face = w > 0 ? -1 : l < 0.5 ? 0 : 1; }
    }
    const k = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2; if (next[k] > best) return face; at[k] += Math.sign(d[k]); next[k] += by[k];
  }
};

export function flicker(parts, { eps = 0.0008, min = 0.01, ground = -Infinity } = {}) {
  const T = triangles(parts), H = grid(T), spots = new Map(), done = new Set(); T.forEach((t, i) => { t.i = i; });
  for (const L of H.values()) for (let i = 1; i < L.length; i++) {
    const t = L[i], [nx, ny, nz] = t.n;
    for (let j = 0; j < i; j++) {
      const o = L[j], w = nx * o.n[0] + ny * o.n[1] + nz * o.n[2]; if (w < 0.9998 && w > -0.9998) continue; const p = o.P[0]; if (Math.abs(nx * p[0] + ny * p[1] + nz * p[2] - t.d) > 1) continue;
      if (o.hi[0] < t.lo[0] - eps || o.lo[0] > t.hi[0] + eps || o.hi[1] < t.lo[1] - eps || o.lo[1] > t.hi[1] + eps || o.hi[2] < t.lo[2] - eps || o.lo[2] > t.hi[2] + eps) continue;
      if (o.name === t.name && o.jt === t.jt && Math.abs(o.c[0] - t.c[0]) < 0.06 * Math.max(o.c[0], t.c[0], 0.05) && Math.abs(o.c[1] - t.c[1]) < 0.06 * Math.max(o.c[1], t.c[1], 0.05) && Math.abs(o.c[2] - t.c[2]) < 0.06 * Math.max(o.c[2], t.c[2], 0.05)) continue;     // the same colour twice: nobody sees it
      const pair = Math.max(t.i, o.i) * T.length + Math.min(t.i, o.i); if (done.has(pair)) continue; done.add(pair);
      const { area, at } = common(t, o); if (area < 1e-4 || at.some((q) => Math.abs(dot(o.n, q) - o.d) > eps)) continue; const m = [0, 1, 2].map((k) => at.reduce((s, q) => s + q[k], 0) / at.length);
      const key = [t.name, o.name].sort().join() + t.n.map((v) => Math.abs(v).toFixed(1)).join() + m.map((v) => Math.round(v / 2)).join() + (w < 0), e = spots.get(key) ?? spots.set(key, { area: 0, m, n: t.n, both: w < 0, parts: [o.name, t.name] }).get(key); e.area += area;
    }
  }
  const cast = caster(H), shown = (e) => (e.both ? [1, -1] : [1]).some((s) => { const o = e.m.map((v, k) => v + s * e.n[k] * 0.006); if (o[1] < ground) return false; let open = 0, shut = 0; for (const d of DIRS) if (s * dot(d, e.n) > 0.15) { const f = cast(o, d); if (f < 0) shut++; else if (f) open++; } return open > shut; });
  return [...spots.values()].filter((e) => e.area >= min && shown(e)).sort((a, b) => b.area - a.area).map((e) => ({ area: e.area, at: e.m, parts: e.parts }));
}
