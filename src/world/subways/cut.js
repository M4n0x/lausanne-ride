// Houses give way to a subway (w19): their walls reach down through the ground and stood across it. What of a drawn chunk of houses
// (src/world/buildings) lies inside a subway is cut out, once, while the chunk is built. Node-safe. Owner: subways.
const SIDE = 0.12, OVER = 0.04, UNDER = 0.3, FRONT = 0.7; // m: wider than the walls, above the ceiling, under the floor, in front of a mouth
const FOOT = 2.6; // m of a stair in front of a mouth that houses leave free too

/** The rooms of parsed subways as convex bodies: [{ box: [x0, y0, z0, x1, y1, z1], planes: [[a, b, c, d], …] (inside: a x + b y + c z + d < 0) }];
 *  `feet`: and the feet of the stairs that lead down to them (a pavilion over the stair hung into it with its walls) */
export function roomsOf(subways, feet = false) {
  const out = [];
  const body = (A, B, s) => { // A, B: { l, r: [x, z], y } on both sides at the two ends
    const R = [A.l, A.r, B.r, B.l]; let area = 0;
    for (let i = 0; i < 4; i++) { const p = R[i], q = R[(i + 1) % 4]; area += p[0] * q[1] - q[0] * p[1]; }
    const sg = Math.sign(area), planes = [];
    for (let i = 0; i < 4; i++) { const p = R[i], q = R[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, a = (sg * (q[1] - p[1])) / l, c = (-sg * (q[0] - p[0])) / l; planes.push([a, 0, c, -a * p[0] - c * p[1]]); }
    const mx = (A.l[0] + A.r[0]) / 2, mz = (A.l[1] + A.r[1]) / 2, dx = (B.l[0] + B.r[0]) / 2 - mx, dz = (B.l[1] + B.r[1]) / 2 - mz, l2 = dx * dx + dz * dz, g = (B.y - A.y) / l2; // floor: y = A.y + g ((x, z) - m) · d
    planes.push([-g * dx, 1, -g * dz, g * (mx * dx + mz * dz) - A.y - s.h - OVER], [g * dx, -1, g * dz, -g * (mx * dx + mz * dz) + A.y - UNDER]);
    const X = R.map((p) => p[0]), Z = R.map((p) => p[1]);
    out.push({ planes, box: [Math.min(...X), Math.min(A.y, B.y) - UNDER, Math.min(...Z), Math.max(...X), Math.max(A.y, B.y) + s.h + OVER, Math.max(...Z)] });
  };
  for (const s of subways) {
    for (const l of s.lines) {
      const S = [...new Set([...l.P.map((p) => p.s), ...l.y.filter((_, i) => !(i % 2)).map((v) => Math.min(v, l.L))])].sort((a, b) => a - b).filter((v, i, A) => !i || v - A[i - 1] > 0.02);
      const at = (v) => { const a = l.at(v, -l.half - SIDE, {}), b = l.at(v, l.half + SIDE, {}); return { l: [a.x, a.z], r: [b.x, b.z], y: l.height(v) }; };
      for (let i = 0; i + 1 < S.length; i++) body(at(S[i]), at(S[i + 1]), s);
    }
    for (const m of s.mouths) if (m.k === 'wall' || m.k === 'portal' || m.k === 'side') {
      const d = Math.max(m.apron ?? 0, FRONT), h = m.w / 2 + SIDE, at = (o) => ({ l: [m.x + m.ux * o + m.uz * h, m.z + m.uz * o - m.ux * h], r: [m.x + m.ux * o - m.uz * h, m.z + m.uz * o + m.ux * h], y: m.y });
      body(at(-0.4), at(d), s);
    } else if (feet) {
      const h = Math.max(m.w / 2, m.fit?.[0] ?? 0), at = (o) => ({ l: [m.x + m.ux * o + m.uz * h, m.z + m.uz * o - m.ux * h], r: [m.x + m.ux * o - m.uz * h, m.z + m.uz * o + m.ux * h], y: m.y });
      body(at(-0.4), at(FOOT), s);
    }
  }
  return out;
}

/** Pieces of the way from (x0, z0) to (x1, z1) in the rooms: [{ f, g: from f to g of it, floor, top: levels in the middle }] */
export function through(rooms, x0, z0, x1, z1) {
  const out = [];
  for (const { box: b, planes: P } of rooms) {
    if (Math.max(x0, x1) < b[0] || Math.min(x0, x1) > b[3] || Math.max(z0, z1) < b[2] || Math.min(z0, z1) > b[5]) continue;
    let f = 0, g = 1;
    for (const [a, h, c, d] of P) if (!h) {
      const p = a * x0 + c * z0 + d, q = a * x1 + c * z1 + d;
      if (p >= 0 && q >= 0) { g = -1; break; }
      if (p > 0) f = Math.max(f, p / (p - q)); else if (q > 0) g = Math.min(g, p / (p - q));
    }
    if (g - f < 1e-4) continue;
    const x = x0 + ((x1 - x0) * (f + g)) / 2, z = z0 + ((z1 - z0) * (f + g)) / 2, up = P.find((p) => p[1] > 0), lo = P.find((p) => p[1] < 0);
    out.push({ f, g, floor: lo[0] * x + lo[2] * z + lo[3] + UNDER, top: -(up[0] * x + up[2] * z + up[3]) - OVER });
  }
  return out;
}

/** One chunk { c: { origin, scale, verts, tris, bld }, pos: u16 x 4, col, ext, idx, sizes? } without what lies in the rooms; the same object when nothing does. */
export function cutRooms(part, rooms) {
  const { c, pos, idx } = part, [ox, oy, oz] = c.origin, k = c.scale, T = idx.length / 3;
  const near = rooms.filter(({ box: b }) => { // (corners of the chunk's own frame)
    return b[3] > ox && b[0] < ox + 65535 * k && b[5] > oz && b[2] < oz + 65535 * k && b[4] > oy;
  });
  if (!near.length) return part;
  const hits = new Map(), V = (i) => [ox + pos[4 * i] * k, oy + pos[4 * i + 1] * k, oz + pos[4 * i + 2] * k];
  for (const r of near) {
    const b = r.box, x0 = (b[0] - ox) / k, x1 = (b[3] - ox) / k, y0 = (b[1] - oy) / k, y1 = (b[4] - oy) / k, z0 = (b[2] - oz) / k, z1 = (b[5] - oz) / k;
    for (let t = 0; t < T; t++) {
      const i = 4 * idx[3 * t], j = 4 * idx[3 * t + 1], m = 4 * idx[3 * t + 2];
      if ((pos[i] < x0 && pos[j] < x0 && pos[m] < x0) || (pos[i] > x1 && pos[j] > x1 && pos[m] > x1) || (pos[i + 2] < z0 && pos[j + 2] < z0 && pos[m + 2] < z0) || (pos[i + 2] > z1 && pos[j + 2] > z1 && pos[m + 2] > z1)
        || (pos[i + 1] < y0 && pos[j + 1] < y0 && pos[m + 1] < y0) || (pos[i + 1] > y1 && pos[j + 1] > y1 && pos[m + 1] > y1)) continue;
      if (!hits.has(t)) hits.set(t, []); hits.get(t).push(r);
    }
  }
  if (!hits.size) return part;
  // a corner: { p: x y z, w: [[vertex, weight] x 3] }
  const made = [], list = new Map();
  for (const [t, R] of hits) {
    let polys = [[0, 1, 2].map((e) => ({ p: V(idx[3 * t + e]), w: [0, 1, 2].map((q) => +(q === e)) }))], cut = false;
    for (const r of R) {
      const next = [];
      for (const poly of polys) {
        const [outside, inner] = split(poly, r.planes);
        if (inner) { cut = true; next.push(...outside); } else next.push(poly);
      }
      polys = next;
    }
    if (cut) list.set(t, polys);
  }
  if (!list.size) return part;
  const from = new Uint32Array(T + 1), I = []; // triangle t begins at from[t] now
  for (let t = 0; t < T; t++) {
    from[t] = I.length / 3;
    const polys = list.get(t), v = [idx[3 * t], idx[3 * t + 1], idx[3 * t + 2]];
    if (!polys) { I.push(...v); continue; }
    for (const poly of polys) {
      const n = poly.map((q) => { const e = q.w.findIndex((f) => f > 0.9999); if (e >= 0) return v[e]; made.push([v, q.w]); return c.verts + made.length - 1; });
      for (let i = 1; i + 1 < n.length; i++) if (n[0] !== n[i] && n[i] !== n[i + 1] && n[0] !== n[i + 1]) I.push(n[0], n[i], n[i + 1]);
    }
  }
  from[T] = I.length / 3;
  const verts = c.verts + made.length, grow = (a) => { const o = new a.constructor(verts * 4); o.set(a.subarray(0, c.verts * 4)); made.forEach(([v, w], n) => { for (let e = 0; e < 4; e++) o[4 * (c.verts + n) + e] = Math.round(w[0] * a[4 * v[0] + e] + w[1] * a[4 * v[1] + e] + w[2] * a[4 * v[2] + e]); }); return o; };
  const out = { ...part, pos: grow(pos), col: grow(part.col), ext: grow(part.ext), idx: verts > 65535 ? new Uint32Array(I) : new idx.constructor(I) };
  out.c = { ...c, verts, tris: from[T], bld: c.bld?.map(([id, s0, n]) => [id, from[s0], from[s0 + n] - from[s0]]) };
  if (part.sizes) {
    const [s0, areas] = part.sizes, A = [];
    for (let t = 0; t < areas.length; t++) for (let i = from[s0 + t]; i < from[s0 + t + 1]; i++) A.push(areas[t]);
    out.sizes = [from[s0], A];
  }
  return out;
}

/** The same for plain arrays { position, index, … } (sizes: { position: 3, … } numbers per vertex): what of the bridges' piers and abutments
 *  (src/world/roads) lies in the rooms is left out; the same object when nothing does. */
export function cutArrays(a, sizes, rooms) {
  const { position: p, index: idx } = a, I = [], made = [], n0 = p.length / 3, V = (i) => [p[3 * i], p[3 * i + 1], p[3 * i + 2]];
  let any = false;
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]], out = (e, lo, hi) => { const A = p[3 * v[0] + e], B = p[3 * v[1] + e], C = p[3 * v[2] + e]; return (A < lo && B < lo && C < lo) || (A > hi && B > hi && C > hi); };
    let polys = null;
    for (const r of rooms) {
      const b = r.box;
      if (out(0, b[0], b[3]) || out(2, b[2], b[5]) || out(1, b[1], b[4])) continue;
      const next = []; let cut = false;
      for (const poly of polys ?? [v.map((i, e) => ({ p: V(i), w: [0, 1, 2].map((q) => +(q === e)) }))]) {
        const [outside, inner] = split(poly, r.planes);
        if (inner) { cut = true; next.push(...outside); } else next.push(poly);
      }
      if (cut) polys = next;
    }
    if (!polys) { I.push(...v); continue; }
    any = true;
    for (const poly of polys) {
      const n = poly.map((q) => { const e = q.w.findIndex((f) => f > 0.9999); if (e >= 0) return v[e]; made.push([v, q.w]); return n0 + made.length - 1; });
      for (let i = 1; i + 1 < n.length; i++) I.push(n[0], n[i], n[i + 1]);
    }
  }
  if (!any) return a;
  const res = { ...a, index: n0 + made.length > 65535 ? new Uint32Array(I) : new idx.constructor(I) };
  for (const [k, n] of Object.entries(sizes)) {
    const o = res[k] = new a[k].constructor((n0 + made.length) * n); o.set(a[k].subarray(0, n0 * n));
    made.forEach(([v, w], m) => { for (let e = 0; e < n; e++) o[(n0 + m) * n + e] = w[0] * a[k][v[0] * n + e] + w[1] * a[k][v[1] * n + e] + w[2] * a[k][v[2] * n + e]; });
  }
  return res;
}

/** Convex polygon → [the parts outside the convex body, the part inside or null] */
function split(poly, planes) {
  const outside = []; let rest = poly;
  for (const [a, b, c, d] of planes) {
    const f = (q) => a * q.p[0] + b * q.p[1] + c * q.p[2] + d, inn = [], ou = [], F = rest.map(f);
    if (F.every((v) => v > -1e-4)) return [outside, null];
    for (let i = 0; i < rest.length; i++) {
      const j = (i + 1) % rest.length, p = rest[i], q = rest[j];
      if (F[i] <= 0) inn.push(p); if (F[i] >= 0) ou.push(p);
      if (F[i] * F[j] < 0) { const t = F[i] / (F[i] - F[j]), m = { p: p.p.map((v, e) => v + (q.p[e] - v) * t), w: p.w.map((v, e) => v + (q.w[e] - v) * t) }; inn.push(m); ou.push(m); }
    }
    if (ou.length > 2) outside.push(ou);
    rest = inn;
    if (rest.length < 3) return [outside, null];
  }
  return [outside, rest];
}
